/**
 * Domain errors. Each carries a stable machine-readable `code` and an HTTP
 * status, so the agent API, server actions and tests all agree on failures.
 */

export type ErrorCode =
  | "unauthenticated"
  | "forbidden"
  | "not_found"
  | "validation_failed"
  | "conflict"
  | "invalid_state_transition"
  | "rate_limited"
  | "capability_unsupported"
  | "simulator_disabled"
  // Agent API specific
  | "credential_invalid"
  | "credential_revoked"
  | "credential_expired"
  | "scope_missing"
  | "campaign_unavailable"
  | "session_ended"
  | "task_already_claimed"
  | "task_not_claimable"
  | "task_blocked"
  | "lease_not_held"
  | "lease_expired"
  | "duplicate_finding"
  | "self_verification_forbidden"
  | "idempotency_key_reused"
  | "idempotency_key_required";

export type FieldErrors = Record<string, string[]>;

export class DomainError extends Error {
  readonly code: ErrorCode;
  readonly status: number;
  readonly details?: Record<string, unknown>;

  constructor(
    code: ErrorCode,
    message: string,
    status: number,
    details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "DomainError";
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

export const unauthenticated = (message = "You need to sign in to do that.") =>
  new DomainError("unauthenticated", message, 401);

export const forbidden = (message = "You are not allowed to do that.") =>
  new DomainError("forbidden", message, 403);

export const notFound = (what = "Resource") =>
  new DomainError("not_found", `${what} not found.`, 404);

export const conflict = (message: string, details?: Record<string, unknown>) =>
  new DomainError("conflict", message, 409, details);

export const invalidTransition = (entity: string, from: string, to: string) =>
  new DomainError(
    "invalid_state_transition",
    `A ${entity} cannot move from "${from}" to "${to}".`,
    409,
    { from, to },
  );

export const validationFailed = (message: string, fieldErrors?: FieldErrors) =>
  new DomainError("validation_failed", message, 422, fieldErrors ? { fieldErrors } : undefined);

export const rateLimited = (retryAfterSeconds: number) =>
  new DomainError(
    "rate_limited",
    "You are doing that too often. Please wait a moment and try again.",
    429,
    { retryAfterSeconds },
  );

export function isDomainError(error: unknown): error is DomainError {
  return error instanceof DomainError;
}

/** Postgres unique-violation, used to translate constraint races into conflicts. */
export function isUniqueViolation(error: unknown, constraint?: string): boolean {
  const seen = new Set<unknown>();
  let current: unknown = error;
  while (current && typeof current === "object" && !seen.has(current)) {
    seen.add(current);
    const candidate = current as { code?: string; constraint?: string; cause?: unknown };
    if (candidate.code === "23505") {
      return constraint ? candidate.constraint === constraint : true;
    }
    current = candidate.cause;
  }
  return false;
}
