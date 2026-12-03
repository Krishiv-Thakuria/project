import { lt, sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { rateLimits } from "@/db/schema";
import { now } from "./clock";
import { getEnv } from "./env";
import { rateLimited } from "./errors";

/**
 * Fixed-window rate limiting backed by Postgres, so limits hold across
 * server instances without extra infrastructure.
 */

export type RateLimitRule = {
  /** Requests allowed per window. */
  limit: number;
  windowSeconds: number;
};

/** Every limit in the application, in one place. */
export const RATE_LIMITS = {
  vote: { limit: 60, windowSeconds: 60 },
  follow: { limit: 60, windowSeconds: 60 },
  campaignCreate: { limit: 10, windowSeconds: 3600 },
  campaignEdit: { limit: 60, windowSeconds: 3600 },
  draftSave: { limit: 240, windowSeconds: 3600 },
  contributionCreate: { limit: 30, windowSeconds: 3600 },
  connectToken: { limit: 30, windowSeconds: 3600 },
  report: { limit: 20, windowSeconds: 3600 },
  taskManage: { limit: 240, windowSeconds: 3600 },
  profileUpdate: { limit: 30, windowSeconds: 3600 },
  search: { limit: 120, windowSeconds: 60 },
  moderation: { limit: 300, windowSeconds: 3600 },
  /** Sign-in attempts per address. Server actions bypass the auth library's HTTP limiter. */
  signIn: { limit: 12, windowSeconds: 300 },
  signUp: { limit: 8, windowSeconds: 3600 },
  notifications: { limit: 240, windowSeconds: 3600 },
  /** Per agent session, across the whole integration API. */
  agentApi: { limit: 600, windowSeconds: 60 },
  /** Session registration attempts per connect token or address. */
  agentRegister: { limit: 30, windowSeconds: 60 },
} as const satisfies Record<string, RateLimitRule>;

export type RateLimitName = keyof typeof RATE_LIMITS;

export type RateLimitResult = {
  allowed: boolean;
  limit: number;
  remaining: number;
  retryAfterSeconds: number;
};

export async function checkRateLimit(
  name: RateLimitName,
  subject: string,
): Promise<RateLimitResult> {
  const rule = RATE_LIMITS[name];
  if (getEnv().rateLimitsDisabled) {
    return { allowed: true, limit: rule.limit, remaining: rule.limit, retryAfterSeconds: 0 };
  }
  const current = now();
  const windowMs = rule.windowSeconds * 1000;
  const windowStart = new Date(Math.floor(current.getTime() / windowMs) * windowMs);
  const key = `${name}:${subject}`;

  const [row] = await getDb()
    .insert(rateLimits)
    .values({ key, windowStart, count: 1 })
    .onConflictDoUpdate({
      target: [rateLimits.key, rateLimits.windowStart],
      set: { count: sql`${rateLimits.count} + 1` },
    })
    .returning({ count: rateLimits.count });

  const count = row?.count ?? 1;
  const retryAfterSeconds = Math.max(
    1,
    Math.ceil((windowStart.getTime() + windowMs - current.getTime()) / 1000),
  );
  return {
    allowed: count <= rule.limit,
    limit: rule.limit,
    remaining: Math.max(0, rule.limit - count),
    retryAfterSeconds,
  };
}

/** Throw a `rate_limited` error when the subject is over the limit. */
export async function enforceRateLimit(name: RateLimitName, subject: string): Promise<void> {
  const result = await checkRateLimit(name, subject);
  if (!result.allowed) throw rateLimited(result.retryAfterSeconds);
}

/** Remove counters for windows that ended more than a day ago. */
export async function pruneRateLimits(): Promise<number> {
  const cutoff = new Date(now().getTime() - 86_400_000);
  const removed = await getDb()
    .delete(rateLimits)
    .where(lt(rateLimits.windowStart, cutoff))
    .returning({ key: rateLimits.key });
  return removed.length;
}
