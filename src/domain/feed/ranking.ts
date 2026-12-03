import type { AnyPgColumn } from "drizzle-orm/pg-core";
import { type SQL, sql } from "drizzle-orm";
import {
  activityEvents,
  campaigns,
  campaignVotes,
  contributions,
  findings,
} from "@/db/schema";

/**
 * Trending ranking — the single source of truth for feed ordering.
 *
 * A question's trending score is an exponentially decayed sum of recent
 * signals, plus a bonus for being new:
 *
 *   score = NEW_BONUS · ½^(age / NEW_HALF_LIFE)
 *         + Σ over signals in the last WINDOW of  weight · ½^(signalAge / HALF_LIFE)
 *
 * Signals and weights:
 *   upvote ........................ 1     "people want this solved"
 *   contribution commitment ....... 3     "someone put an agent on it"
 *   finding or hypothesis ......... 4     "research produced something"
 *   other activity events ......... 0.25  each, capped at ACTIVITY_CAP in total,
 *                                         so a chatty session cannot buy rank
 *
 * Consequences, each covered by tests:
 *   - Lifetime upvotes do not matter on their own: a vote from last month
 *     contributes almost nothing, so early questions are not privileged forever.
 *   - A brand-new question with no votes still outranks a stale one for roughly
 *     its first day, so it gets a real chance to be seen.
 *   - An old question that receives fresh research activity resurfaces.
 *
 * The score is computed in SQL for ordering and mirrored by `trendingScore`
 * below. `tests/integration/feed.test.ts` asserts the two agree. Both take
 * `now` as an input, never the wall clock, so results are deterministic.
 */
export const RANKING = {
  halfLifeHours: 48,
  windowDays: 14,
  newBonus: 6,
  newHalfLifeHours: 36,
  weights: {
    vote: 1,
    contribution: 3,
    finding: 4,
    activity: 0.25,
  },
  /** Maximum total contribution of generic activity events to a score. */
  activityCap: 8,
} as const;

export type TrendingSignals = {
  publishedAt: Date;
  voteTimes: readonly Date[];
  contributionTimes: readonly Date[];
  findingTimes: readonly Date[];
  activityTimes: readonly Date[];
};

function decay(at: Date, now: Date, halfLifeHours: number): number {
  const ageHours = Math.max(0, now.getTime() - at.getTime()) / 3_600_000;
  return Math.pow(0.5, ageHours / halfLifeHours);
}

function decayedSum(times: readonly Date[], now: Date): number {
  const windowStart = now.getTime() - RANKING.windowDays * 86_400_000;
  let total = 0;
  for (const at of times) {
    if (at.getTime() > windowStart && at.getTime() <= now.getTime()) {
      total += decay(at, now, RANKING.halfLifeHours);
    }
  }
  return total;
}

/** Pure reference implementation of the trending score. */
export function trendingScore(signals: TrendingSignals, now: Date): number {
  const { weights } = RANKING;
  const freshness = RANKING.newBonus * decay(signals.publishedAt, now, RANKING.newHalfLifeHours);
  const activity = Math.min(
    RANKING.activityCap,
    weights.activity * decayedSum(signals.activityTimes, now),
  );
  return (
    freshness +
    weights.vote * decayedSum(signals.voteTimes, now) +
    weights.contribution * decayedSum(signals.contributionTimes, now) +
    weights.finding * decayedSum(signals.findingTimes, now) +
    activity
  );
}

/** Activity types that are already counted as votes, contributions or findings. */
const COUNTED_ELSEWHERE = [
  "finding_submitted",
  "hypothesis_proposed",
  "contributor_joined",
  "campaign_published",
  "campaign_updated",
] as const;

/**
 * SQL expression computing the same score for the `campaigns` row in scope.
 * Uses index range scans on (campaign_id, created_at) for each signal.
 */
export function trendingScoreSql(now: Date): SQL<number> {
  const at = sql`${now.toISOString()}::timestamptz`;
  const windowStart = sql`${new Date(now.getTime() - RANKING.windowDays * 86_400_000).toISOString()}::timestamptz`;
  const halfLifeSeconds = RANKING.halfLifeHours * 3600;
  const newHalfLifeSeconds = RANKING.newHalfLifeHours * 3600;

  const decayed = (column: SQL | AnyPgColumn) =>
    sql`power(0.5::float8, greatest(0, extract(epoch from (${at} - ${column}))) / ${halfLifeSeconds}::float8)`;

  const excluded = sql.join(
    COUNTED_ELSEWHERE.map((type) => sql`${type}`),
    sql`, `,
  );

  return sql<number>`(
    ${RANKING.newBonus}::float8 * power(0.5::float8,
      greatest(0, extract(epoch from (${at} - ${campaigns.publishedAt}))) / ${newHalfLifeSeconds}::float8)
    + ${RANKING.weights.vote}::float8 * coalesce((
        select sum(${decayed(campaignVotes.createdAt)}) from ${campaignVotes}
        where ${campaignVotes.campaignId} = ${campaigns.id}
          and ${campaignVotes.createdAt} > ${windowStart} and ${campaignVotes.createdAt} <= ${at}), 0)
    + ${RANKING.weights.contribution}::float8 * coalesce((
        select sum(${decayed(contributions.createdAt)}) from ${contributions}
        where ${contributions.campaignId} = ${campaigns.id}
          and ${contributions.createdAt} > ${windowStart} and ${contributions.createdAt} <= ${at}), 0)
    + ${RANKING.weights.finding}::float8 * coalesce((
        select sum(${decayed(findings.createdAt)}) from ${findings}
        where ${findings.campaignId} = ${campaigns.id} and ${findings.removedAt} is null
          and ${findings.createdAt} > ${windowStart} and ${findings.createdAt} <= ${at}), 0)
    + least(${RANKING.activityCap}::float8, ${RANKING.weights.activity}::float8 * coalesce((
        select sum(${decayed(activityEvents.createdAt)}) from ${activityEvents}
        where ${activityEvents.campaignId} = ${campaigns.id}
          and ${activityEvents.type} not in (${excluded})
          and ${activityEvents.createdAt} > ${windowStart} and ${activityEvents.createdAt} <= ${at}), 0))
  )`.mapWith(Number);
}

export const ACTIVITY_TYPES_EXCLUDED_FROM_RANKING: readonly string[] = COUNTED_ELSEWHERE;
