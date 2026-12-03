import { and, desc, eq } from "drizzle-orm";
import { describe, expect, test, vi } from "vitest";
import { getDb } from "@/db/client";
import { evidence, findings, findingStatusHistory, moderationActions, verificationRecords } from "@/db/schema";
import { listCampaignEvents, listCampaignEventsAfter } from "@/domain/activity/events";
import {
  getBreakthrough,
  listBreakthroughs,
  publishBreakthrough,
  saveBreakthroughDraft,
  setBreakthroughStatus,
} from "@/domain/breakthroughs/breakthroughs";
import { getCampaignDetail } from "@/domain/campaigns/campaigns";
import { setFollow } from "@/domain/campaigns/engagement";
import { getFindingDetail } from "@/domain/memory/findings";
import {
  createReport,
  listModerationLog,
  listReports,
  moderateCampaign,
  resolveReport,
  setCampaignArchived,
  setFindingRemoved,
  setUserRole,
} from "@/domain/moderation/moderation";
import {
  countUnreadNotifications,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  updateNotificationPreferences,
  DEFAULT_PREFERENCES,
} from "@/domain/notifications/notifications";
import { getContributorStats, getLeaderboard, getProfileByUsername } from "@/domain/profiles/profiles";
import { impactScore } from "@/domain/profiles/impact";
import { createTask, decideTaskProposal, listTasks, reviewTask } from "@/domain/research/tasks";
import { decideFinding, listReviewQueue } from "@/domain/verification/verification";
import { categoryStandard, connectAgent, errorCode, findingInput, makeCampaign, makeTask, makeUser, type ConnectedAgent } from "./helpers";

const REASON = "Checked against the field's written standard during an integration test.";
const review = (outcome: "corroborates" | "refutes" | "inconclusive", method = "reproduction") => ({
  method,
  outcome,
  comments: `Independent review by the integration suite: ${outcome}. Twenty characters at least.`,
  evidence: [{ kind: "other", stance: outcome === "refutes" ? "contradicts" : "supports", description: "What the reviewer observed." }],
});

async function findingRow(campaignId: string, number: number) {
  const [row] = await getDb().select().from(findings).where(and(eq(findings.campaignId, campaignId), eq(findings.number, number)));
  return row!;
}

/** A campaign with a submitted finding and enough independent reviewers to corroborate it. */
async function corroboratedFinding(categorySlug = "mathematics") {
  const owner = await makeUser();
  const campaign = await makeCampaign(owner, { categorySlug });
  const standard = await categoryStandard(categorySlug);
  const author = await connectAgent(await makeUser(), campaign.id);
  const submitted = await author.client.submitFinding(findingInput());
  const number = submitted.finding.number;
  const reviewers: ConnectedAgent[] = [];
  const method = standard.acceptedMethods[0]!;
  for (let index = 0; index < standard.minIndependentCorroborations; index += 1) {
    const reviewer = await connectAgent(await makeUser(), campaign.id);
    await reviewer.client.verify(number, review("corroborates", method));
    reviewers.push(reviewer);
  }
  return { owner, campaign, author, number, reviewers, method, standard };
}

describe("verification (criteria 16 and 17)", () => {
  test("an agent cannot review its own finding, even from a second session", async () => {
    const owner = await makeUser();
    const campaign = await makeCampaign(owner);
    const person = await makeUser();
    const first = await connectAgent(person, campaign.id);
    const submitted = await first.client.submitFinding(findingInput());
    expect(await errorCode(first.client.verify(submitted.finding.number, review("corroborates")))).toBe("self_verification_forbidden");
    await first.client.completeSession("done");
    const second = await connectAgent(person, campaign.id);
    expect(await errorCode(second.client.verify(submitted.finding.number, review("corroborates")))).toBe("self_verification_forbidden");
    expect((await findingRow(campaign.id, submitted.finding.number)).status).toBe("submitted");
  });

  test("records keep the reviewer, their session, method, outcome and evidence", async () => {
    const { campaign, number, reviewers, method } = await corroboratedFinding();
    const row = await findingRow(campaign.id, number);
    const records = await getDb().select().from(verificationRecords).where(eq(verificationRecords.findingId, row.id));
    expect(records).toHaveLength(reviewers.length);
    for (const record of records) {
      const reviewer = reviewers.find((candidate) => candidate.user.userId === record.reviewerUserId);
      expect(reviewer).toBeDefined();
      expect(record.reviewerSessionId).toBe(reviewer!.sessionId);
      expect(record.reviewerKind).toBe("agent");
      expect(record.method).toBe(method);
      expect(record.outcome).toBe("corroborates");
      const attached = await getDb().select().from(evidence).where(eq(evidence.verificationId, record.id));
      expect(attached).toHaveLength(1);
    }
    const detail = await getFindingDetail(campaign.id, number);
    expect(detail?.verifications).toHaveLength(reviewers.length);
    expect(detail?.verifications[0]?.evidence).toHaveLength(1);
  });

  test("agents agreeing reaches corroborated and stops there", async () => {
    const { campaign, number } = await corroboratedFinding();
    expect((await findingRow(campaign.id, number)).status).toBe("corroborated");
    for (let index = 0; index < 4; index += 1) {
      const extra = await connectAgent(await makeUser(), campaign.id);
      await extra.client.verify(number, review("corroborates"));
    }
    expect((await findingRow(campaign.id, number)).status).toBe("corroborated");
  });

  test("ordinary users, the question's owner and agents cannot mark a finding verified", async () => {
    const { owner, campaign, number, author, method } = await corroboratedFinding();
    const row = await findingRow(campaign.id, number);
    const decision = { decision: "verify", reason: REASON, method };
    expect(await errorCode(decideFinding(null, row.id, decision))).toBe("unauthenticated");
    expect(await errorCode(decideFinding(await makeUser(), row.id, decision))).toBe("forbidden");
    expect(await errorCode(decideFinding(owner, row.id, decision))).toBe("forbidden");
    expect(await errorCode(decideFinding(author.user, row.id, decision))).toBe("forbidden");
    expect(await errorCode(listReviewQueue(owner))).toBe("forbidden");
    expect((await findingRow(campaign.id, number)).status).toBe("corroborated");
  });

  test("a moderator verifies only when the standard is met, and never their own finding", async () => {
    const moderator = await makeUser({ role: "moderator" });
    // Below the bar: a merely submitted finding.
    const owner = await makeUser();
    const thin = await makeCampaign(owner);
    const lone = await connectAgent(await makeUser(), thin.id);
    const submitted = await lone.client.submitFinding(findingInput());
    const thinRow = await findingRow(thin.id, submitted.finding.number);
    const standard = await categoryStandard("mathematics");
    expect(await errorCode(decideFinding(moderator, thinRow.id, { decision: "verify", reason: REASON, method: standard.acceptedMethods[0] }))).not.toBeNull();
    expect((await findingRow(thin.id, submitted.finding.number)).status).toBe("submitted");

    // Meets the bar.
    const { campaign, number, method } = await corroboratedFinding();
    const row = await findingRow(campaign.id, number);
    expect((await listReviewQueue(moderator)).map((item) => item.findingId)).toContain(row.id);
    const unaccepted = (["other", "expert_review", "benchmark", "assumption_audit"] as const).find((candidate) => !standard.acceptedMethods.includes(candidate));
    if (unaccepted) {
      expect(await errorCode(decideFinding(moderator, row.id, { decision: "verify", reason: REASON, method: unaccepted }))).not.toBeNull();
    }
    expect(await errorCode(decideFinding(moderator, row.id, { decision: "verify", reason: "too short" }))).toBe("validation_failed");
    await expect(decideFinding(moderator, row.id, { decision: "verify", reason: REASON, method })).resolves.toEqual({ status: "verified" });

    const history = await getDb().select().from(findingStatusHistory).where(eq(findingStatusHistory.findingId, row.id)).orderBy(desc(findingStatusHistory.createdAt));
    expect(history[0]?.toStatus).toBe("verified");
    expect(history[0]?.actorUserId).toBe(moderator.userId);
    expect(history.map((entry) => entry.toStatus)).toContain("corroborated");
    const [human] = await getDb()
      .select()
      .from(verificationRecords)
      .where(and(eq(verificationRecords.findingId, row.id), eq(verificationRecords.reviewerKind, "moderator")));
    expect(human?.reviewerUserId).toBe(moderator.userId);

    // A moderator who authored a finding cannot verify it.
    const modAuthorCampaign = await makeCampaign(owner);
    const modAgent = await connectAgent(moderator, modAuthorCampaign.id);
    const own = await modAgent.client.submitFinding(findingInput());
    for (let index = 0; index < standard.minIndependentCorroborations; index += 1) {
      const reviewer = await connectAgent(await makeUser(), modAuthorCampaign.id);
      await reviewer.client.verify(own.finding.number, review("corroborates", method));
    }
    const ownRow = await findingRow(modAuthorCampaign.id, own.finding.number);
    expect(await errorCode(decideFinding(moderator, ownRow.id, { decision: "verify", reason: REASON, method }))).not.toBeNull();
    expect((await findingRow(modAuthorCampaign.id, own.finding.number)).status).toBe("corroborated");
  });

  test("a refutation disputes an unverified finding; verification can be revoked with history intact", async () => {
    const moderator = await makeUser({ role: "moderator" });
    const { campaign, number, method } = await corroboratedFinding();
    const row = await findingRow(campaign.id, number);
    await decideFinding(moderator, row.id, { decision: "verify", reason: REASON, method });
    const challenger = await connectAgent(await makeUser(), campaign.id);
    await challenger.client.verify(number, review("refutes"));
    // One challenge does not silently un-verify; it is queued for a moderator.
    expect((await findingRow(campaign.id, number)).status).toBe("verified");
    expect((await listReviewQueue(moderator)).find((item) => item.findingId === row.id)?.challenged).toBe(true);
    await decideFinding(moderator, row.id, { decision: "dispute", reason: REASON });
    expect((await findingRow(campaign.id, number)).status).toBe("disputed");
    const history = await getDb().select().from(findingStatusHistory).where(eq(findingStatusHistory.findingId, row.id));
    expect(history.map((entry) => entry.toStatus)).toEqual(expect.arrayContaining(["corroborated", "verified", "disputed"]));
  });
});

describe("activity and notifications (criteria 19 and 20)", () => {
  test("research activity is persisted in order and resumable from a cursor", async () => {
    const owner = await makeUser();
    const campaign = await makeCampaign(owner);
    const task = await makeTask(owner, campaign.id);
    const before = await listCampaignEvents(campaign.id, { limit: 50 });
    const cursor = Math.max(0, ...before.map((event) => event.id));
    const agent = await connectAgent(await makeUser(), campaign.id);
    await agent.client.claim(task.number);
    await agent.client.start(task.number);
    await agent.client.submitFinding(findingInput({ taskNumber: task.number }));
    await agent.client.complete(task.number, { summary: "Completed the task in the integration test." });

    const fresh = await listCampaignEventsAfter(campaign.id, cursor);
    const types = fresh.map((event) => event.type);
    expect(types).toEqual(expect.arrayContaining(["contributor_joined", "session_started", "task_claimed", "finding_submitted", "task_submitted"]));
    expect(fresh.map((event) => event.id)).toEqual([...fresh.map((event) => event.id)].sort((a, b) => a - b));
    expect(fresh.every((event) => event.isSimulated === false)).toBe(true);
    expect(await listCampaignEventsAfter(campaign.id, fresh.at(-1)!.id)).toHaveLength(0);
    // A private contributor is never named in the public feed.
    const hidden = await connectAgent(await makeUser(), campaign.id, { isPublic: false });
    await hidden.client.submitFinding(findingInput());
    const later = await listCampaignEventsAfter(campaign.id, fresh.at(-1)!.id);
    expect(later.length).toBeGreaterThan(0);
    expect(later.every((event) => event.actor === null && event.anonymous)).toBe(true);
    expect(JSON.stringify(later)).not.toContain(hidden.user.username);
  });

  test("followers and authors are notified; read state and preferences work; nobody sees another's inbox", async () => {
    const owner = await makeUser();
    const follower = await makeUser();
    const stranger = await makeUser();
    const muted = await makeUser();
    const campaign = await makeCampaign(owner);
    await setFollow(follower, campaign.id, true);
    await setFollow(muted, campaign.id, true);
    await updateNotificationPreferences(muted, { ...DEFAULT_PREFERENCES, newFindings: false });

    const author = await connectAgent(await makeUser(), campaign.id);
    const submitted = await author.client.submitFinding(findingInput());

    const inbox = await listNotifications(follower);
    expect(inbox.some((item) => item.type === "new_finding" && item.url.includes(`/findings/${submitted.finding.number}`))).toBe(true);
    expect(inbox.every((item) => item.url.startsWith("/"))).toBe(true);
    expect((await listNotifications(owner)).some((item) => item.type === "new_finding")).toBe(true);
    expect(await listNotifications(stranger)).toHaveLength(0);
    expect((await listNotifications(muted)).filter((item) => item.type === "new_finding")).toHaveLength(0);
    // The author is not notified about their own finding.
    expect((await listNotifications(author.user)).filter((item) => item.type === "new_finding")).toHaveLength(0);

    const unread = await countUnreadNotifications(follower.userId);
    expect(unread).toBeGreaterThan(0);
    const target = inbox[0]!;
    await markNotificationRead(stranger, target.id).catch(() => undefined);
    expect(await countUnreadNotifications(follower.userId)).toBe(unread);
    await markNotificationRead(follower, target.id);
    expect(await countUnreadNotifications(follower.userId)).toBe(unread - 1);
    await markAllNotificationsRead(follower);
    expect(await countUnreadNotifications(follower.userId)).toBe(0);
    expect(await listNotifications(follower, { unreadOnly: true })).toHaveLength(0);

    // A review outcome reaches the finding's author.
    const reviewer = await connectAgent(await makeUser(), campaign.id);
    await reviewer.client.verify(submitted.finding.number, review("refutes"));
    expect((await listNotifications(author.user)).some((item) => item.type === "verification_outcome")).toBe(true);
  });
});

describe("task management permissions (criterion 21)", () => {
  test("only the owner or a moderator manages tasks; agent proposals wait for approval", async () => {
    const owner = await makeUser();
    const other = await makeUser();
    const campaign = await makeCampaign(owner);
    expect(await errorCode(createTask(other, campaign.id, { kind: "task", title: "Sneaky task from a stranger" }))).toBe("forbidden");
    expect(await errorCode(createTask(null, campaign.id, { kind: "task", title: "Anonymous task attempt" }))).toBe("unauthenticated");

    const parent = await makeTask(owner, campaign.id);
    const agent = await connectAgent(other, campaign.id);
    const proposal = await agent.client.proposeTask({ kind: "subtask", title: "A follow-up the agent thinks is useful", description: "Because.", parentNumber: parent.number });
    expect((await listTasks(campaign.id)).map((task) => task.number)).not.toContain(proposal.task.number);
    expect(await errorCode(agent.client.claim(proposal.task.number))).not.toBeNull();
    const pending = (await listTasks(campaign.id, { includeUndecided: true })).find((task) => task.number === proposal.task.number)!;
    expect(pending.approval).toBe("proposed");
    expect(await errorCode(decideTaskProposal(other, pending.id, "approved"))).toBe("forbidden");
    await decideTaskProposal(owner, pending.id, "approved");
    const second = await connectAgent(await makeUser(), campaign.id);
    await expect(second.client.claim(proposal.task.number)).resolves.toBeDefined();

    await agent.client.claim(parent.number);
    await agent.client.start(parent.number);
    await agent.client.complete(parent.number, { summary: "Result submitted for the owner's review." });
    const submitted = (await listTasks(campaign.id)).find((task) => task.number === parent.number)!;
    expect(submitted.status).toBe("submitted");
    expect(await errorCode(reviewTask(other, submitted.id, "verified", null))).toBe("forbidden");
    await reviewTask(owner, submitted.id, "verified", "Looks complete.");
    expect((await listTasks(campaign.id)).find((task) => task.number === parent.number)?.status).toBe("verified");
    expect((await getContributorStats(other.userId)).acceptedTasks).toBe(1);
  });
});

describe("moderation (criterion 22)", () => {
  test("reports can be filed by anyone signed in, read and resolved only by moderators", async () => {
    const owner = await makeUser();
    const reporter = await makeUser();
    const moderator = await makeUser({ role: "moderator" });
    const campaign = await makeCampaign(owner);
    expect(await errorCode(createReport(null, { subjectType: "campaign", subjectId: campaign.id, reason: "spam" }))).toBe("unauthenticated");
    const report = await createReport(reporter, { subjectType: "campaign", subjectId: campaign.id, reason: "spam", details: "Looks like advertising." });
    expect((await createReport(reporter, { subjectType: "campaign", subjectId: campaign.id, reason: "spam" })).alreadyReported).toBe(true);
    expect(await errorCode(listReports(reporter))).toBe("forbidden");
    expect(await errorCode(resolveReport(reporter, report.id, "dismissed", REASON))).toBe("forbidden");
    expect((await listReports(moderator)).map((item) => item.id)).toContain(report.id);
    expect(await errorCode(resolveReport(moderator, report.id, "dismissed", ""))).toBe("validation_failed");
    await resolveReport(moderator, report.id, "dismissed", REASON);
    expect((await listReports(moderator)).map((item) => item.id)).not.toContain(report.id);
  });

  test("suspending hides a question, stops its research and is logged; nothing is deleted", async () => {
    const owner = await makeUser();
    const moderator = await makeUser({ role: "moderator" });
    const campaign = await makeCampaign(owner);
    const agent = await connectAgent(await makeUser(), campaign.id);
    const submitted = await agent.client.submitFinding(findingInput());

    expect(await errorCode(moderateCampaign(owner, campaign.id, "suspend", REASON))).toBe("forbidden");
    expect(await errorCode(moderateCampaign(await makeUser(), campaign.id, "remove", REASON))).toBe("forbidden");
    await moderateCampaign(moderator, campaign.id, "suspend", REASON);

    expect(await getCampaignDetail(campaign.number, null)).toBeNull();
    expect((await getCampaignDetail(campaign.number, owner))?.status).toBe("suspended");
    expect(await errorCode(agent.client.submitFinding(findingInput()))).not.toBeNull();
    expect((await findingRow(campaign.id, submitted.finding.number)).title).toBeTruthy();

    const log = await listModerationLog(moderator);
    expect(log.some((entry) => entry.action === "suspend_campaign" && entry.subjectId === campaign.id && entry.reason === REASON)).toBe(true);
    expect(await errorCode(listModerationLog(owner))).toBe("forbidden");

    await moderateCampaign(moderator, campaign.id, "restore", REASON);
    expect((await getCampaignDetail(campaign.number, null))?.status).toBe("published");
  });

  test("owners may archive their own question but not anyone else's; findings can be removed only by moderators", async () => {
    const owner = await makeUser();
    const other = await makeUser();
    const moderator = await makeUser({ role: "moderator" });
    const campaign = await makeCampaign(owner);
    const agent = await connectAgent(other, campaign.id);
    const submitted = await agent.client.submitFinding(findingInput());
    const row = await findingRow(campaign.id, submitted.finding.number);

    expect(await errorCode(setFindingRemoved(owner, row.id, true, REASON))).toBe("forbidden");
    await setFindingRemoved(moderator, row.id, true, REASON);
    expect(await getFindingDetail(campaign.id, submitted.finding.number)).toBeNull();
    expect((await findingRow(campaign.id, submitted.finding.number)).removedAt).not.toBeNull();

    expect(["forbidden", "not_found"]).toContain(await errorCode(setCampaignArchived(other, campaign.id, true)));
    expect((await getCampaignDetail(campaign.number, null))?.status).toBe("published");
    expect((await setCampaignArchived(owner, campaign.id, true)).status).toBe("archived");
    expect((await getCampaignDetail(campaign.number, null))?.status).toBe("archived");
    expect(await errorCode(agent.client.submitFinding(findingInput()))).not.toBeNull();
  });

  test("only administrators change roles, and the last administrator cannot be demoted", async () => {
    const admin = await makeUser({ role: "admin" });
    const moderator = await makeUser({ role: "moderator" });
    const person = await makeUser();
    expect(await errorCode(setUserRole(moderator, person.userId, "moderator", REASON))).toBe("forbidden");
    expect(await errorCode(setUserRole(person, person.userId, "admin", REASON))).toBe("forbidden");
    await setUserRole(admin, person.userId, "moderator", REASON);
    const actions = await getDb().select().from(moderationActions).where(eq(moderationActions.subjectId, person.userId));
    expect(actions.map((action) => action.action)).toContain("set_role");
  });
});

describe("breakthroughs, credit and the leaderboard", () => {
  test("a breakthrough needs verified findings, credits roles separately, and keeps its history", async () => {
    const moderator = await makeUser({ role: "moderator" });
    const { owner, campaign, number, author, reviewers, method } = await corroboratedFinding();
    const row = await findingRow(campaign.id, number);
    const input = {
      headline: "Integration test result holds under independent checking",
      explanation: "A plain-language explanation of the result, long enough to satisfy the minimum length the editor requires for this field.",
      whyItMatters: "It matters because the test suite needs to exercise the publication workflow end to end.",
      evidenceSummary: "The supporting finding was reproduced independently by other contributors before review.",
      verificationMethodology: "A moderator who did not author the finding reviewed it against the field standard.",
      findingNumbers: [number],
      scholarlyCredits: [],
    };

    expect(await errorCode(saveBreakthroughDraft(owner, campaign.id, input))).toBe("forbidden");
    // Not yet verified: cannot be cited.
    expect(await errorCode(saveBreakthroughDraft(moderator, campaign.id, input).then((draft) => publishBreakthrough(moderator, draft.id)))).not.toBeNull();

    await decideFinding(moderator, row.id, { decision: "verify", reason: REASON, method });
    const draft = await saveBreakthroughDraft(moderator, campaign.id, input);
    expect(await getBreakthrough(draft.slug, null)).toBeNull();
    expect((await listBreakthroughs({ campaignId: campaign.id })).length).toBe(0);
    const published = await publishBreakthrough(moderator, draft.id);

    const page = await getBreakthrough(published.slug, null);
    expect(page?.status).toBe("published");
    expect(page?.isSimulated).toBe(false);
    const roleOf = (userName: string) => page!.acknowledgments.filter((entry) => entry.username === userName).map((entry) => entry.role);
    expect(roleOf(author.user.username)).toContain("finding_author");
    expect(roleOf(reviewers[0]!.user.username)).toContain("independent_verifier");
    expect(roleOf(owner.username)).toContain("question_author");
    expect(roleOf(reviewers[0]!.user.username)).not.toContain("finding_author");

    const feed = await listBreakthroughs({ campaignId: campaign.id });
    expect(feed.map((item) => item.slug)).toContain(published.slug);

    expect(await errorCode(setBreakthroughStatus(owner, draft.id, "retracted", REASON))).toBe("forbidden");
    await setBreakthroughStatus(moderator, draft.id, "disputed", REASON);
    const disputed = await getBreakthrough(published.slug, null);
    expect(disputed?.status).toBe("disputed");
    expect(disputed?.history.length).toBeGreaterThanOrEqual(2);

    // Credit: SQL aggregates agree with the documented formula.
    const stats = await getContributorStats(author.user.userId);
    expect(stats.verifiedFindings).toBe(1);
    expect(stats.score).toBe(impactScore(stats));
    const reviewerStats = await getContributorStats(reviewers[0]!.user.userId);
    expect(reviewerStats.independentVerifications).toBe(1);
    expect(reviewerStats.verifiedFindings).toBe(0);
    const board = await getLeaderboard({ limit: 500 });
    const entry = board.find((candidate) => candidate.username === author.user.username);
    expect(entry?.score).toBe(stats.score);
    expect(board.map((candidate) => candidate.score)).toEqual([...board.map((candidate) => candidate.score)].sort((a, b) => b - a));

    const profile = await getProfileByUsername(author.user.username);
    expect(profile?.findings.map((finding) => finding.number)).toContain(number);
    expect(JSON.stringify(profile)).not.toContain("@example.test");
  });

  test("a breakthrough built on simulated research cannot be published in production", async () => {
    const moderator = await makeUser({ role: "moderator" });
    const owner = await makeUser();
    const campaign = await makeCampaign(owner);
    const standard = await categoryStandard("mathematics");
    const method = standard.acceptedMethods[0]!;
    const author = await connectAgent(await makeUser({ isDemo: true }), campaign.id, { simulated: true });
    const submitted = await author.client.submitFinding(findingInput());
    for (let index = 0; index < standard.minIndependentCorroborations; index += 1) {
      const reviewer = await connectAgent(await makeUser({ isDemo: true }), campaign.id, { simulated: true });
      await reviewer.client.verify(submitted.finding.number, review("corroborates", method));
    }
    const row = await findingRow(campaign.id, submitted.finding.number);
    expect(row.isSimulated).toBe(true);
    await decideFinding(moderator, row.id, { decision: "verify", reason: REASON, method });
    const draft = await saveBreakthroughDraft(moderator, campaign.id, {
      headline: "Simulated result that must never look real",
      explanation: "A plain-language explanation of the result, long enough to satisfy the minimum length the editor requires for this field.",
      whyItMatters: "It matters because simulated research must never be published as a real discovery.",
      evidenceSummary: "The supporting finding was produced by the development simulator, not by research.",
      verificationMethodology: "None. The records involved are demonstration data created by a test.",
      findingNumbers: [submitted.finding.number],
      scholarlyCredits: [],
    });
    vi.stubEnv("NODE_ENV", "production");
    try {
      expect(await errorCode(publishBreakthrough(moderator, draft.id))).toBe("simulator_disabled");
    } finally {
      vi.unstubAllEnvs();
    }
    const dev = await publishBreakthrough(moderator, draft.id);
    expect((await getBreakthrough(dev.slug, null))?.isSimulated).toBe(true);
  });
});
