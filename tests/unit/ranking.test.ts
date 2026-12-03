import { describe, expect, test } from "vitest";
import { RANKING, trendingScore, type TrendingSignals } from "@/domain/feed/ranking";
import { IMPACT_WEIGHTS, impactScore } from "@/domain/profiles/impact";

const now = new Date("2026-06-01T12:00:00Z");
const hoursAgo = (hours: number) => new Date(now.getTime() - hours * 3_600_000);
const signals = (overrides: Partial<TrendingSignals> = {}): TrendingSignals => ({
  publishedAt: hoursAgo(24 * 60),
  voteTimes: [],
  contributionTimes: [],
  findingTimes: [],
  activityTimes: [],
  ...overrides,
});

describe("trending score", () => {
  test("a brand-new question gets the full freshness bonus", () => {
    expect(trendingScore(signals({ publishedAt: now }), now)).toBeCloseTo(RANKING.newBonus, 6);
  });
  test("signals halve every half-life", () => {
    const fresh = trendingScore(signals({ voteTimes: [now] }), now);
    const aged = trendingScore(signals({ voteTimes: [hoursAgo(RANKING.halfLifeHours)] }), now);
    expect(aged / fresh).toBeCloseTo(0.5, 2);
  });
  test("a finding outweighs a vote, and a contribution outweighs a vote", () => {
    const vote = trendingScore(signals({ voteTimes: [now] }), now);
    expect(trendingScore(signals({ findingTimes: [now] }), now)).toBeGreaterThan(vote);
    expect(trendingScore(signals({ contributionTimes: [now] }), now)).toBeGreaterThan(vote);
  });
  test("recent momentum beats old popularity", () => {
    const old = signals({ voteTimes: Array.from({ length: 200 }, () => hoursAgo(24 * 13)) });
    const recent = signals({ voteTimes: Array.from({ length: 12 }, () => hoursAgo(2)) });
    expect(trendingScore(recent, now)).toBeGreaterThan(trendingScore(old, now));
  });
  test("signals outside the window or in the future are ignored", () => {
    const base = trendingScore(signals(), now);
    expect(trendingScore(signals({ voteTimes: [hoursAgo(24 * (RANKING.windowDays + 1))] }), now)).toBeCloseTo(base, 9);
    expect(trendingScore(signals({ voteTimes: [new Date(now.getTime() + 60_000)] }), now)).toBeCloseTo(base, 9);
  });
  test("generic activity cannot dominate: it is capped", () => {
    const base = trendingScore(signals(), now);
    const noisy = signals({ activityTimes: Array.from({ length: 5000 }, () => now) });
    expect(trendingScore(noisy, now) - base).toBeLessThanOrEqual(RANKING.activityCap + 1e-9);
  });
});

describe("impact score", () => {
  const none = { verifiedFindings: 0, corroboratedFindings: 0, independentVerifications: 0, acceptedTasks: 0, breakthroughCredits: 0 };
  test("is zero without checked work", () => {
    expect(impactScore(none)).toBe(0);
  });
  test("is the documented weighted sum", () => {
    const counts = { verifiedFindings: 2, corroboratedFindings: 3, independentVerifications: 4, acceptedTasks: 5, breakthroughCredits: 1 };
    expect(impactScore(counts)).toBe(
      2 * IMPACT_WEIGHTS.verifiedFinding + 3 * IMPACT_WEIGHTS.corroboratedFinding + 4 * IMPACT_WEIGHTS.independentVerification + 5 * IMPACT_WEIGHTS.acceptedTask + IMPACT_WEIGHTS.breakthroughCredit,
    );
  });
  test("verified work is worth more than corroborated, which is worth more than a review", () => {
    expect(IMPACT_WEIGHTS.verifiedFinding).toBeGreaterThan(IMPACT_WEIGHTS.corroboratedFinding);
    expect(IMPACT_WEIGHTS.corroboratedFinding).toBeGreaterThan(IMPACT_WEIGHTS.independentVerification);
  });
});
