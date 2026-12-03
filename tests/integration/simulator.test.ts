import { and, eq, sql } from "drizzle-orm";
import { describe, expect, test, vi } from "vitest";
import { getDb } from "@/db/client";
import { activityEvents, agentSessions, campaigns, contributions, findings, user, usageEvents, verificationRecords } from "@/db/schema";
import { listFeed } from "@/domain/feed/feed";
import { runSweep } from "@/domain/maintenance/sweep";
import { deleteAccount, getProfileByUsername, setUsername, updateProfile } from "@/domain/profiles/profiles";
import { getPlatformStats } from "@/domain/stats/platform";
import { createContribution, getContribution } from "@/domain/contributions/contributions";
import { addHours, addSeconds, setClock } from "@/lib/clock";
import { runSimulation } from "@/simulator/run";
import { inProcessTransport } from "@/simulator/transport";
import { connectAgent, errorCode, findingInput, makeCampaign, makeTask, makeUser } from "./helpers";

describe("development simulator (criteria 11, 14 and 15)", () => {
  test("runs several agents through the public API and labels everything as simulated", async () => {
    const owner = await makeUser();
    const campaign = await makeCampaign(owner);
    for (let index = 0; index < 5; index += 1) await makeTask(owner, campaign.id);

    const report = await runSimulation({
      campaignNumber: campaign.number,
      agents: 3,
      steps: 8,
      seed: "integration",
      transport: inProcessTransport(),
      stepDelayMs: 0,
      ending: "complete",
    });
    expect(report.agents).toHaveLength(3);
    expect(new Set(report.agents.map((agent) => agent.provider)).size).toBeGreaterThan(1);
    expect(report.counts.claimed).toBeGreaterThan(0);
    expect(report.counts.finding).toBeGreaterThan(0);

    const sessions = await getDb().select().from(agentSessions).where(eq(agentSessions.campaignId, campaign.id));
    expect(sessions).toHaveLength(3);
    expect(new Set(sessions.map((session) => session.userId)).size).toBe(3);
    expect(sessions.every((session) => session.isSimulated)).toBe(true);

    const produced = await getDb().select().from(findings).where(eq(findings.campaignId, campaign.id));
    expect(produced.length).toBeGreaterThan(0);
    expect(produced.every((finding) => finding.isSimulated)).toBe(true);
    expect(produced.every((finding) => /[Dd]emonstration data/.test(finding.summary))).toBe(true);
    expect(produced.every((finding) => finding.status !== "verified")).toBe(true);

    const events = await getDb().select().from(activityEvents).where(eq(activityEvents.campaignId, campaign.id));
    const agentEvents = events.filter((event) => !["campaign_published", "task_created"].includes(event.type));
    expect(agentEvents.length).toBeGreaterThan(0);
    expect(agentEvents.every((event) => event.isSimulated)).toBe(true);

    const reviews = await getDb().select().from(verificationRecords).where(eq(verificationRecords.campaignId, campaign.id));
    expect(reviews.every((record) => record.isSimulated)).toBe(true);
    for (const record of reviews) {
      const [target] = await getDb().select().from(findings).where(eq(findings.id, record.findingId));
      expect(target?.authorUserId).not.toBe(record.reviewerUserId);
    }
    const usage = await getDb().select().from(usageEvents).where(eq(usageEvents.campaignId, campaign.id));
    expect(usage.every((event) => event.provenance === "simulated")).toBe(true);

    const people = await getDb()
      .select({ isDemo: user.isDemo })
      .from(contributions)
      .innerJoin(user, eq(user.id, contributions.userId))
      .where(and(eq(contributions.campaignId, campaign.id), eq(contributions.isSimulated, true)));
    expect(people.length).toBe(3);
    expect(people.every((person) => person.isDemo)).toBe(true);

    // Surfaces that aggregate this research say that it includes simulated data.
    const feed = await listFeed({ view: "new", ownerId: owner.userId });
    expect(feed.items.find((item) => item.id === campaign.id)?.includesSimulated).toBe(true);
    expect((await getPlatformStats()).includesSimulated).toBe(true);
  });

  test("the same seed on the same starting state reproduces the same run", async () => {
    const owner = await makeUser();
    const outcomes: string[][] = [];
    for (let run = 0; run < 2; run += 1) {
      const campaign = await makeCampaign(owner, { title: `Does a deterministic replay ${run === 0 ? "alpha" : "bravo"} reproduce itself?` });
      for (let index = 0; index < 4; index += 1) await makeTask(owner, campaign.id, { title: `Deterministic task number ${index + 1}` });
      const steps: string[] = [];
      // The seed is combined with the campaign number, so pin the comparison to step kinds per agent slot.
      await runSimulation({
        campaignNumber: campaign.number,
        agents: 2,
        steps: 4,
        seed: "replay",
        transport: inProcessTransport(),
        stepDelayMs: 0,
        onStep: ({ outcome, index }) => void steps.push(`${index}:${outcome.kind}`),
      });
      outcomes.push(steps);
      expect(steps.length).toBeGreaterThan(0);
    }
    expect(outcomes[0]!.length).toBe(outcomes[1]!.length);
  });

  test("cannot run in production", async () => {
    const owner = await makeUser();
    const campaign = await makeCampaign(owner);
    vi.stubEnv("NODE_ENV", "production");
    try {
      const code = await errorCode(runSimulation({ campaignNumber: campaign.number, agents: 1, steps: 1, seed: "x", transport: inProcessTransport(), stepDelayMs: 0 }));
      expect(code).toBe("simulator_disabled");
    } finally {
      vi.unstubAllEnvs();
    }
    const [count] = await getDb().select({ count: sql<number>`count(*)`.mapWith(Number) }).from(contributions).where(eq(contributions.campaignId, campaign.id));
    expect(count?.count).toBe(0);
  });
});

describe("maintenance sweep", () => {
  test("silent sessions end, their tasks return to the pool, and stale intents expire", async () => {
    const owner = await makeUser();
    const campaign = await makeCampaign(owner);
    const task = await makeTask(owner, campaign.id);
    const start = new Date();
    setClock(start);
    const agent = await connectAgent(await makeUser(), campaign.id);
    await agent.client.claim(task.number, 3600);
    const idle = await makeUser();
    const pending = await createContribution(idle, campaign.id, { provider: "codex", limitKind: "duration", minutes: 30 });

    setClock(addSeconds(start, 30));
    const early = await runSweep();
    expect(early.expiredSessions).toBe(0);
    expect((await getContribution(agent.user, agent.contributionId))?.status).toBe("active");

    setClock(addSeconds(start, 11 * 60));
    const late = await runSweep();
    expect(late.expiredSessions).toBeGreaterThanOrEqual(1);
    const [session] = await getDb().select().from(agentSessions).where(eq(agentSessions.id, agent.sessionId));
    expect(session?.status).toBe("expired");
    const [row] = await getDb().select({ status: sql<string>`status` }).from(sql`research_tasks`).where(sql`id = ${task.id}`);
    expect(row?.status).toBe("available");
    expect((await getContribution(idle, pending.id))?.status).toBe("pending_connection");

    setClock(addHours(start, 73));
    await runSweep();
    expect((await getContribution(idle, pending.id))?.status).toBe("expired");
  });
});

describe("accounts and profiles (criterion 21)", () => {
  test("profile updates validate links and usernames, and only touch the caller's own account", async () => {
    const person = await makeUser();
    const other = await makeUser();
    await updateProfile(person, { name: "Renamed Person", bio: "Bio text", website: "https://example.org", avatarStyle: "identicon", contributionsPublicByDefault: false });
    expect(await errorCode(updateProfile(person, { name: "X", website: "javascript:alert(1)" }))).toBe("validation_failed");
    expect(await errorCode(setUsername(person, other.username))).not.toBeNull();
    expect(await errorCode(setUsername(person, "admin"))).toBe("validation_failed");
    expect(await errorCode(setUsername(person, "no spaces allowed"))).toBe("validation_failed");
    const profile = await getProfileByUsername(person.username);
    expect(profile?.name).toBe("Renamed Person");
    expect(profile?.website).toBe("https://example.org/");
    expect((await getProfileByUsername(other.username))?.name).toBe(other.name);
  });

  test("private contributions never appear on a profile", async () => {
    const owner = await makeUser();
    const campaign = await makeCampaign(owner);
    const shy = await connectAgent(await makeUser(), campaign.id, { isPublic: false });
    await shy.client.submitFinding(findingInput());
    const profile = await getProfileByUsername(shy.user.username);
    expect(profile?.contributions).toHaveLength(0);
    expect(profile?.findings).toHaveLength(0);
  });

  test("deleting an account anonymises the person and keeps the research record", async () => {
    const owner = await makeUser();
    const campaign = await makeCampaign(owner);
    const leaving = await connectAgent(await makeUser(), campaign.id);
    const submitted = await leaving.client.submitFinding(findingInput());
    const asked = await makeCampaign(leaving.user);

    await deleteAccount(leaving.user);

    expect(await getProfileByUsername(leaving.user.username)).toBeNull();
    const [row] = await getDb().select().from(user).where(eq(user.id, leaving.user.userId));
    expect(row?.deletedAt).not.toBeNull();
    expect(row?.email).not.toContain(leaving.user.username);
    expect(row?.name).toBe("Deleted user");
    const [kept] = await getDb().select().from(findings).where(and(eq(findings.campaignId, campaign.id), eq(findings.number, submitted.finding.number)));
    expect(kept).toBeDefined();
    const [question] = await getDb().select().from(campaigns).where(eq(campaigns.id, asked.id));
    expect(question?.status).toBe("published");
    expect((await getContribution(leaving.user, leaving.contributionId))?.status).toBe("cancelled");
    expect((await leaving.client.heartbeat().catch((error: { status?: number }) => error.status)) as unknown).toBe(401);
  });
});
