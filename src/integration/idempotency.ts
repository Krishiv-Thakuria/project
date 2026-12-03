import { and, eq, lt } from "drizzle-orm";
import { type Db, getDb } from "@/db/client";
import { idempotencyKeys } from "@/db/schema";
import { now } from "@/lib/clock";
import { DomainError } from "@/lib/errors";
import { stableHash } from "@/lib/hash";

/**
 * Idempotent writes for the agent API.
 *
 * An agent that does not know whether a request arrived (timeout, dropped
 * connection, crash) retries it with the same `Idempotency-Key`. The first
 * request runs; every repeat gets the first request's stored response and
 * nothing happens twice.
 *
 * The key row and the operation commit in the same transaction. If two copies
 * of a request race, the second blocks on the unique index until the first
 * commits and then replays its response. If the operation fails, nothing is
 * stored, so a corrected retry with the same key is allowed.
 */

export const IDEMPOTENCY_HEADER = "Idempotency-Key";
export const IDEMPOTENCY_RETENTION_HOURS = 48;

const KEY_PATTERN = /^[A-Za-z0-9._:\-]{8,128}$/;

export type StoredResponse = { status: number; body: unknown };
export type IdempotentResult = StoredResponse & { replayed: boolean };

export function parseIdempotencyKey(raw: string | null): string | null {
  if (raw === null || raw === "") return null;
  if (!KEY_PATTERN.test(raw)) {
    throw new DomainError(
      "validation_failed",
      "Idempotency-Key must be 8 to 128 characters: letters, digits, dot, underscore, colon or hyphen.",
      400,
    );
  }
  return raw;
}

export async function runIdempotent(
  scope: { sessionId: string; operation: string; key: string | null; request: unknown },
  run: (db: Db) => Promise<StoredResponse>,
  db: Db = getDb(),
): Promise<IdempotentResult> {
  if (!scope.key) {
    return { ...(await run(db)), replayed: false };
  }
  const key = scope.key;
  const requestHash = stableHash(scope.request ?? null);

  return db.transaction(async (tx) => {
    const inserted = await tx
      .insert(idempotencyKeys)
      .values({
        agentSessionId: scope.sessionId,
        operation: scope.operation,
        key,
        requestHash,
        responseStatus: 0,
        responseBody: {},
        createdAt: now(),
      })
      .onConflictDoNothing()
      .returning({ id: idempotencyKeys.id });

    if (inserted.length === 0) {
      const [existing] = await tx
        .select()
        .from(idempotencyKeys)
        .where(
          and(
            eq(idempotencyKeys.agentSessionId, scope.sessionId),
            eq(idempotencyKeys.operation, scope.operation),
            eq(idempotencyKeys.key, key),
          ),
        );
      if (!existing || existing.requestHash !== requestHash) {
        throw new DomainError(
          "idempotency_key_reused",
          "This Idempotency-Key was already used with a different request. Use a new key for a new request.",
          409,
        );
      }
      return { status: existing.responseStatus, body: existing.responseBody, replayed: true };
    }

    const response = await run(tx);
    await tx
      .update(idempotencyKeys)
      .set({ responseStatus: response.status, responseBody: response.body ?? {} })
      .where(eq(idempotencyKeys.id, inserted[0]!.id));
    return { ...response, replayed: false };
  });
}

/** Drop stored responses that are past the retention window. */
export async function pruneIdempotencyKeys(db: Db = getDb()): Promise<number> {
  const cutoff = new Date(now().getTime() - IDEMPOTENCY_RETENTION_HOURS * 3_600_000);
  const removed = await db
    .delete(idempotencyKeys)
    .where(lt(idempotencyKeys.createdAt, cutoff))
    .returning({ id: idempotencyKeys.id });
  return removed.length;
}
