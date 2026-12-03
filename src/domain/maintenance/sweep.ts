import { expireStaleContributions } from "@/domain/contributions/contributions";
import { expireSilentSessions } from "@/domain/contributions/sessions";
import { expireLeases } from "@/domain/research/leases";
import { pruneIdempotencyKeys } from "@/integration/idempotency";
import { pruneRateLimits } from "@/lib/rate-limit";

export type SweepResult = {
  expiredLeases: number;
  expiredSessions: number;
  expiredContributions: number;
  prunedRateLimits: number;
  prunedIdempotencyKeys: number;
};

/**
 * Periodic housekeeping. Everything here also happens lazily when the
 * relevant data is next touched, so the sweep only bounds how stale the
 * public view can get when nobody is looking. Safe to run concurrently.
 */
export async function runSweep(): Promise<SweepResult> {
  // Sessions first: ending a silent session releases its leases.
  const expiredSessions = await expireSilentSessions();
  const expiredLeases = await expireLeases();
  const expiredContributions = await expireStaleContributions();
  const prunedRateLimits = await pruneRateLimits();
  const prunedIdempotencyKeys = await pruneIdempotencyKeys();
  return { expiredLeases, expiredSessions, expiredContributions, prunedRateLimits, prunedIdempotencyKeys };
}
