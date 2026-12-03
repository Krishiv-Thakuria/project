import { eq, sql } from "drizzle-orm";
import { describe, expect, test } from "vitest";
import { getDb } from "@/db/client";
import { campaignRevisions, campaigns, campaignVotes } from "@/db/schema";
import {
  deleteDraft,
  getCampaignDetail,
  getCampaignForEdit,
  getDraft,
  listDrafts,
  publishCampaign,
  saveDraft,
  updateCampaign,
} from "@/domain/campaigns/campaigns";
import { setFollow, setVote } from "@/domain/campaigns/engagement";
import { listFeed } from "@/domain/feed/feed";
import { trendingScore } from "@/domain/feed/ranking";
import { findSimilarQuestions, searchEverything, searchQuestions } from "@/domain/search/search";
import { setClock } from "@/lib/clock";
import { errorCode, makeCampaign, makeUser, questionInput } from "./helpers";

describe("posing a question (criterion 3)", () => {
  test("draft → publish → edit, with revisions kept", async () => {
    const author = await makeUser();
    const draft = await saveDraft(author, { title: "A half-written thought" });
    expect((await listDrafts(author)).map((item) => item.id)).toContain(draft.id);
    // A draft is invisible to everyone else.
    const stranger = await makeUser();
    expect(await getDraft(stranger, draft.id).catch(() => null)).toBeNull();

    const input = questionInput({ sources: [{ url: "https://example.org/background", title: "Background" }], goalResearchHours: 40 });
    const published = await publishCampaign(author, input, { draftId: draft.id });
    expect(published.number).toBeGreaterThan(0);
    expect(published.slug).toMatch(/^[a-z0-9-]+$/);
    expect(await listDrafts(author)).toHaveLength(0);

    const detail = await getCampaignDetail(published.number, null);
    expect(detail?.title).toBe(input.title);
    expect(detail?.status).toBe("published");
    expect(detail?.goalResearchMinutes).toBe(40 * 60);
    expect(detail?.sources.map((source) => source.url)).toEqual(["https://example.org/background"]);

    const editable = await getCampaignForEdit(author, published.number);
    await updateCampaign(author, published.id, { ...input, title: `${input.title.slice(0, -1)} at all?`, whyItMatters: "Because tests matter." });
    const after = await getCampaignDetail(published.number, null);
    expect(after?.title).toMatch(/at all\?$/);
    expect(after?.whyItMatters).toBe("Because tests matter.");
    expect(editable?.title).toBe(input.title);
    const revisions = await getDb().select().from(campaignRevisions).where(eq(campaignRevisions.campaignId, published.id));
    expect(revisions.length).toBeGreaterThanOrEqual(1);
  });

  test("validation rejects thin questions and unsafe source links", async () => {
    const author = await makeUser();
    expect(await errorCode(publishCampaign(author, questionInput({ title: "Too short" }), { draftId: null }))).toBe("validation_failed");
    expect(await errorCode(publishCampaign(author, questionInput({ description: "tiny" }), { draftId: null }))).toBe("validation_failed");
    expect(await errorCode(publishCampaign(author, questionInput({ categorySlug: "no-such-category" }), { draftId: null }))).toBe("validation_failed");
    expect(
      await errorCode(publishCampaign(author, questionInput({ sources: [{ url: "javascript:alert(1)", title: "x" }] }), { draftId: null })),
    ).toBe("validation_failed");
  });

  test("signed-out visitors cannot publish; drafts cannot be deleted by others", async () => {
    expect(await errorCode(publishCampaign(null, questionInput(), { draftId: null }))).toBe("unauthenticated");
    const author = await makeUser();
    const other = await makeUser();
    const draft = await saveDraft(author, { title: "Mine" });
    await deleteDraft(other, draft.id).catch(() => undefined);
    expect((await listDrafts(author)).map((item) => item.id)).toContain(draft.id);
  });

  test("only the owner (or a moderator) can edit (criterion 21)", async () => {
    const owner = await makeUser();
    const other = await makeUser();
    const moderator = await makeUser({ role: "moderator" });
    const campaign = await makeCampaign(owner);
    const input = questionInput();
    expect(await errorCode(updateCampaign(other, campaign.id, input))).toBe("forbidden");
    expect(await errorCode(updateCampaign(null, campaign.id, input))).toBe("unauthenticated");
    expect(await getCampaignForEdit(other, campaign.number).catch(() => null)).toBeNull();
    await expect(updateCampaign(moderator, campaign.id, input)).resolves.toBeTruthy();
  });
});

describe("voting (criteria 4 and 5)", () => {
  test("upvote, repeat, remove, repeat: the count never drifts", async () => {
    const owner = await makeUser();
    const voter = await makeUser();
    const campaign = await makeCampaign(owner);
    // The author's own upvote is recorded at publication, so counts start at 1.
    expect(await setVote(voter, campaign.id, true)).toEqual({ voted: true, upvoteCount: 2 });
    expect(await setVote(voter, campaign.id, true)).toEqual({ voted: true, upvoteCount: 2 });
    expect(await setVote(voter, campaign.id, false)).toEqual({ voted: false, upvoteCount: 1 });
    expect(await setVote(voter, campaign.id, false)).toEqual({ voted: false, upvoteCount: 1 });
    // The author cannot vote twice either.
    expect(await setVote(owner, campaign.id, true)).toEqual({ voted: true, upvoteCount: 1 });
    expect(await errorCode(setVote(null, campaign.id, true))).toBe("unauthenticated");
  });

  test("forty simultaneous votes from one person count once", async () => {
    const owner = await makeUser();
    const voter = await makeUser();
    const campaign = await makeCampaign(owner);
    await Promise.all(Array.from({ length: 40 }, () => setVote(voter, campaign.id, true)));
    const [row] = await getDb().select({ count: campaigns.upvoteCount }).from(campaigns).where(eq(campaigns.id, campaign.id));
    const [votes] = await getDb().select({ count: sql<number>`count(*)`.mapWith(Number) }).from(campaignVotes).where(eq(campaignVotes.campaignId, campaign.id));
    expect(row?.count).toBe(2);
    expect(votes?.count).toBe(2);
  });

  test("many people voting concurrently are all counted", async () => {
    const owner = await makeUser();
    const campaign = await makeCampaign(owner);
    const voters = await Promise.all(Array.from({ length: 12 }, () => makeUser()));
    await Promise.all(voters.map((voter) => setVote(voter, campaign.id, true)));
    const detail = await getCampaignDetail(campaign.number, voters[0]);
    expect(detail?.stats.upvotes).toBe(13);
    expect(detail?.viewer.hasVoted).toBe(true);
  });
});

describe("following (criterion 6)", () => {
  test("follow and unfollow are idempotent", async () => {
    const owner = await makeUser();
    const fan = await makeUser();
    const campaign = await makeCampaign(owner);
    // The author follows their own question from the start.
    expect((await setFollow(fan, campaign.id, true)).followerCount).toBe(2);
    expect((await setFollow(fan, campaign.id, true)).followerCount).toBe(2);
    expect((await getCampaignDetail(campaign.number, fan))?.viewer.isFollowing).toBe(true);
    expect((await setFollow(fan, campaign.id, false)).followerCount).toBe(1);
    expect((await setFollow(fan, campaign.id, false)).followerCount).toBe(1);
  });
});

describe("feed (criteria 1, 7 and 8)", () => {
  test("anyone can read the feed; category filter and sort orders hold", async () => {
    const owner = await makeUser();
    const start = new Date("2026-03-01T00:00:00Z");
    setClock(start);
    const older = await makeCampaign(owner, { categorySlug: "history" });
    setClock(new Date(start.getTime() + 3_600_000));
    const newer = await makeCampaign(owner, { categorySlug: "history" });
    setClock(new Date(start.getTime() + 2 * 3_600_000));
    const voters = await Promise.all(Array.from({ length: 3 }, () => makeUser()));
    for (const voter of voters) await setVote(voter, older.id, true);
    const reference = new Date(start.getTime() + 3 * 3_600_000);

    const newest = await listFeed({ view: "new", categorySlug: "history", pageSize: 100, viewer: null, now: reference });
    const ids = newest.items.map((item) => item.id);
    expect(ids.indexOf(newer.id)).toBeLessThan(ids.indexOf(older.id));
    expect(newest.items.every((item) => item.category.slug === "history")).toBe(true);

    const top = await listFeed({ view: "top", categorySlug: "history", pageSize: 100, now: reference });
    const topIds = top.items.map((item) => item.id);
    expect(topIds.indexOf(older.id)).toBeLessThan(topIds.indexOf(newer.id));

    const unanswered = await listFeed({ view: "unanswered", categorySlug: "history", pageSize: 100, now: reference });
    expect(unanswered.items.map((item) => item.id)).toEqual(expect.arrayContaining([older.id, newer.id]));

    const mine = await listFeed({ view: "new", ownerId: owner.userId, pageSize: 1, page: 2, now: reference });
    expect(mine.items).toHaveLength(1);
    expect(mine.items[0]?.id).toBe(older.id);
    expect(mine.startRank).toBe(2);
  });

  test("the SQL trending score matches the documented TypeScript reference", async () => {
    const owner = await makeUser();
    const start = new Date("2026-04-10T00:00:00Z");
    setClock(start);
    const campaign = await makeCampaign(owner);
    const voteTimes: Date[] = [start]; // the author's vote at publication
    for (let index = 0; index < 5; index += 1) {
      const at = new Date(start.getTime() + (index + 1) * 5 * 3_600_000);
      setClock(at);
      await setVote(await makeUser(), campaign.id, true);
      voteTimes.push(at);
    }
    const reference = new Date(start.getTime() + 60 * 3_600_000);
    const feed = await listFeed({ view: "trending", ownerId: owner.userId, now: reference });
    const item = feed.items.find((entry) => entry.id === campaign.id);
    const expected = trendingScore({ publishedAt: start, voteTimes, contributionTimes: [], findingTimes: [], activityTimes: [] }, reference);
    expect(item).toBeDefined();
    expect((item as unknown as { score: number }).score).toBeCloseTo(expected, 4);
  });

  test("suspended and draft questions never appear", async () => {
    const owner = await makeUser();
    const campaign = await makeCampaign(owner);
    await getDb().update(campaigns).set({ status: "suspended" }).where(eq(campaigns.id, campaign.id));
    const feed = await listFeed({ view: "new", ownerId: owner.userId });
    expect(feed.items.map((item) => item.id)).not.toContain(campaign.id);
    expect(await getCampaignDetail(campaign.number, null)).toBeNull();
    expect(await getCampaignDetail(campaign.number, owner)).not.toBeNull();
  });
});

describe("search (criterion 7)", () => {
  test("finds questions by words in the title, tolerates typos, filters by category", async () => {
    const owner = await makeUser();
    const campaign = await makeCampaign(owner, {
      title: "Why do quetzalcoatlus fossils cluster near Zanzibarite outcrops?",
      categorySlug: "history",
    });
    const hits = await searchQuestions("quetzalcoatlus fossils");
    expect(hits.map((hit) => hit.number)).toContain(campaign.number);
    const fuzzy = await searchQuestions("quetzalcoatlus fosils zanzibarite");
    expect(fuzzy.map((hit) => hit.number)).toContain(campaign.number);
    expect((await searchQuestions("quetzalcoatlus", { categorySlug: "mathematics" })).map((hit) => hit.number)).not.toContain(campaign.number);
    expect((await searchQuestions("quetzalcoatlus", { categorySlug: "history" })).map((hit) => hit.number)).toContain(campaign.number);

    const everything = await searchEverything(owner.username);
    expect(everything.people.map((person) => person.username)).toContain(owner.username);
  });

  test("search input is treated as data, not as query syntax", async () => {
    for (const hostile of ["'; drop table campaigns; --", "a & | ! ( ) : *", "%_\\", "<script>alert(1)</script>", "\u0000"]) {
      await expect(searchEverything(hostile)).resolves.toBeDefined();
    }
    const [row] = await getDb().select({ count: sql<number>`count(*)`.mapWith(Number) }).from(campaigns);
    expect(row!.count).toBeGreaterThan(0);
  });

  test("near-duplicate titles are suggested while posing", async () => {
    const owner = await makeUser();
    const campaign = await makeCampaign(owner, { title: "Is every xylophonic permutation group brambleworthy?" });
    const similar = await findSimilarQuestions("Is every xylophonic permutation group brambleworthy");
    expect(similar[0]?.number).toBe(campaign.number);
    expect(await findSimilarQuestions("Is every xylophonic permutation group brambleworthy", { excludeId: campaign.id })).toEqual([]);
  });
});
