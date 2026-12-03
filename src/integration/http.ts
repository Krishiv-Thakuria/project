import { randomUUID } from "node:crypto";
import type { z } from "zod";
import { type Db, getDb } from "@/db/client";
import { fieldErrorsFrom } from "@/domain/campaigns/schemas";
import type { AgentContext } from "@/domain/research/agent-context";
import type { AgentSessionStatus } from "@/db/schema";
import { DomainError, type ErrorCode, isDomainError, validationFailed } from "@/lib/errors";
import { sha256 } from "@/lib/hash";
import { enforceRateLimit } from "@/lib/rate-limit";
import { authenticateAgent, type SessionScope } from "./credentials";
import { IDEMPOTENCY_HEADER, parseIdempotencyKey, runIdempotent } from "./idempotency";

export const API_VERSION = "v1";
export const API_BASE_PATH = `/api/agent/${API_VERSION}`;

/** Largest request body accepted, in bytes. Artifacts are the biggest payload. */
export const MAX_BODY_BYTES = 512_000;

type Schema = z.ZodType;

type OperationCommon = {
  /** Stable operation name, e.g. `findings.create`. Also the idempotency namespace. */
  id: string;
  method: "GET" | "POST";
  /** Path below the API base, in OpenAPI form: `/tasks/{taskNumber}/claim`. */
  path: string;
  tag: string;
  summary: string;
  description?: string;
  params?: z.ZodObject;
  query?: z.ZodObject;
  body?: Schema;
  successStatus?: 200 | 201;
  /** Error codes this operation is known to return, beyond the universal ones. */
  errors?: readonly ErrorCode[];
  responseExample?: unknown;
};

export type RunContext = {
  db: Db;
  params: Record<string, unknown>;
  query: Record<string, unknown>;
  body: unknown;
};

export type SessionOperation = OperationCommon & {
  auth: "session";
  scope: SessionScope;
  /** `required`: writes that create records. `supported`: naturally repeatable writes. */
  idempotency: "required" | "supported" | "none";
  allowPaused?: boolean;
  allowEnded?: boolean;
  run: (ctx: RunContext & { agent: AgentContext; sessionStatus: AgentSessionStatus }) => Promise<unknown>;
};

export type ConnectOperation = OperationCommon & {
  auth: "connect";
  run: (ctx: RunContext & { token: string }) => Promise<unknown>;
};

export type PublicOperation = OperationCommon & {
  auth: "none";
  run: (ctx: RunContext) => Promise<unknown>;
};

export type Operation = SessionOperation | ConnectOperation | PublicOperation;

function bearerToken(request: Request): string {
  const header = request.headers.get("authorization") ?? "";
  const match = /^Bearer\s+(\S+)$/i.exec(header.trim());
  if (!match) {
    throw new DomainError(
      "credential_invalid",
      "Send the credential as: Authorization: Bearer <token>.",
      401,
    );
  }
  return match[1]!;
}

function parseWith(schema: Schema | undefined, value: unknown, what: string): unknown {
  if (!schema) return value;
  const parsed = schema.safeParse(value);
  if (!parsed.success) {
    throw validationFailed(`The ${what} is invalid.`, fieldErrorsFrom(parsed.error));
  }
  return parsed.data;
}

async function readJsonBody(request: Request): Promise<unknown> {
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (declared > MAX_BODY_BYTES) {
    throw new DomainError("validation_failed", "The request body is too large.", 413);
  }
  const text = await request.text();
  if (Buffer.byteLength(text, "utf8") > MAX_BODY_BYTES) {
    throw new DomainError("validation_failed", "The request body is too large.", 413);
  }
  if (text.trim() === "") return {};
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new DomainError("validation_failed", "The request body is not valid JSON.", 400);
  }
}

function json(status: number, body: unknown, requestId: string, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-request-id": requestId,
      "x-api-version": API_VERSION,
      "x-content-type-options": "nosniff",
      ...extra,
    },
  });
}

export function errorResponse(error: unknown, requestId: string): Response {
  if (isDomainError(error)) {
    const headers: Record<string, string> = {};
    const retryAfter = error.details?.retryAfterSeconds;
    if (error.code === "rate_limited" && typeof retryAfter === "number") {
      headers["retry-after"] = String(retryAfter);
    }
    if (error.status === 401) headers["www-authenticate"] = 'Bearer realm="agent-api"';
    return json(
      error.status,
      {
        error: {
          code: error.code,
          message: error.message,
          ...(error.details ? { details: error.details } : {}),
          requestId,
        },
      },
      requestId,
      headers,
    );
  }
  console.error(`[agent-api] request ${requestId} failed`, error);
  return json(
    500,
    {
      error: {
        code: "internal_error",
        message: "Something went wrong on our side. The request can be retried with the same Idempotency-Key.",
        requestId,
      },
    },
    requestId,
  );
}

type RouteContext = { params: Promise<Record<string, string | string[] | undefined>> };

/**
 * Turn an operation definition into a Next.js route handler. All of the
 * cross-cutting behaviour of the agent API lives here, once: authentication,
 * scope checks, rate limiting, validation, idempotency and the error envelope.
 */
export function routeHandler(operation: Operation) {
  return async function handler(request: Request, context: RouteContext): Promise<Response> {
    // Reading the request before anything else keeps every handler, including
    // GET, a request-time handler: Next.js never prerenders one at build time.
    const correlation = request.headers.get("x-correlation-id");
    const requestId = randomUUID();
    try {
      void correlation;
      const rawParams = await context.params;
      const params = parseWith(operation.params, rawParams, "path") as Record<string, unknown>;
      const url = new URL(request.url);
      const query = parseWith(
        operation.query,
        Object.fromEntries(url.searchParams.entries()),
        "query string",
      ) as Record<string, unknown>;
      const rawBody = operation.method === "POST" ? await readJsonBody(request) : undefined;
      const status = operation.successStatus ?? 200;

      if (operation.auth === "none") {
        const body = parseWith(operation.body, rawBody, "request body");
        return json(status, await operation.run({ db: getDb(), params, query, body }), requestId);
      }

      const token = bearerToken(request);

      if (operation.auth === "connect") {
        // Keyed by the token's hash so guesses against one token are throttled
        // without the raw credential ever being written anywhere.
        await enforceRateLimit("agentRegister", sha256(token).slice(0, 32));
        const body = parseWith(operation.body, rawBody, "request body");
        return json(status, await operation.run({ db: getDb(), params, query, body, token }), requestId);
      }

      const { agent, sessionStatus } = await authenticateAgent(token, operation.scope, {
        allowPaused: operation.allowPaused,
        allowEnded: operation.allowEnded,
      });
      await enforceRateLimit("agentApi", agent.sessionId);
      const body = parseWith(operation.body, rawBody, "request body");

      if (operation.idempotency === "none") {
        return json(status, await operation.run({ db: getDb(), params, query, body, agent, sessionStatus }), requestId);
      }

      const key = parseIdempotencyKey(request.headers.get(IDEMPOTENCY_HEADER));
      if (!key && operation.idempotency === "required") {
        throw new DomainError(
          "idempotency_key_required",
          `This operation creates a record, so it needs an ${IDEMPOTENCY_HEADER} header. Generate one per logical request and reuse it when retrying.`,
          400,
        );
      }
      const result = await runIdempotent(
        { sessionId: agent.sessionId, operation: operation.id, key, request: { params, query, body: rawBody } },
        async (db) => ({
          status,
          body: await operation.run({ db, params, query, body, agent, sessionStatus }),
        }),
      );
      return json(result.status, result.body, requestId, result.replayed ? { "idempotent-replayed": "true" } : {});
    } catch (error) {
      return errorResponse(error, requestId);
    }
  };
}
