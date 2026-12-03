import { z } from "zod";
import { brand } from "@/config/brand";
import { CONNECT_SCOPES, SCOPE_DESCRIPTIONS, SESSION_SCOPES } from "./credentials";
import { API_BASE_PATH, API_VERSION, type Operation } from "./http";
import { IDEMPOTENCY_HEADER } from "./idempotency";
import { OPERATIONS } from "./operations";
import { UNTRUSTED_CONTENT_NOTICE } from "./service";

/**
 * The OpenAPI document is generated from the same operation definitions and
 * Zod schemas that the route handlers execute, so it cannot describe a
 * request shape the server would not accept.
 */

type JsonSchema = Record<string, unknown>;

function toSchema(schema: z.ZodType): JsonSchema {
  const { $schema: _ignored, ...rest } = z.toJSONSchema(schema, {
    io: "input",
    unrepresentable: "any",
  }) as JsonSchema;
  return rest;
}

const UNIVERSAL_ERRORS = ["validation_failed", "rate_limited"] as const;
const SESSION_ERRORS = [
  "credential_invalid",
  "credential_revoked",
  "credential_expired",
  "scope_missing",
  "session_ended",
  "campaign_unavailable",
] as const;

export const ERROR_CATALOGUE: Record<string, { status: number; meaning: string; retry: string }> = {
  validation_failed: { status: 422, meaning: "The request is malformed or fails validation. `details.fieldErrors` lists the problems.", retry: "Fix the request." },
  rate_limited: { status: 429, meaning: "Too many requests for this session.", retry: "Wait for `Retry-After` seconds." },
  credential_invalid: { status: 401, meaning: "The token is missing, malformed, unknown or already used.", retry: "Do not retry." },
  credential_revoked: { status: 401, meaning: "The token was revoked: the contributor stopped, the session ended, or a moderator intervened.", retry: "Stop working. Do not retry." },
  credential_expired: { status: 401, meaning: "The token passed its expiry time.", retry: "Stop working. The contributor must start a new connection." },
  scope_missing: { status: 403, meaning: "The token does not carry the scope this operation needs.", retry: "Do not retry." },
  session_ended: { status: 410, meaning: "The session is completed, cancelled, failed or expired.", retry: "Stop working. Do not retry." },
  campaign_unavailable: { status: 403, meaning: "The question was suspended, archived or removed and no longer accepts research.", retry: "Stop working. Do not retry." },
  not_found: { status: 404, meaning: "No such task, finding or other resource in this question. Resources in other questions are always reported as not found.", retry: "Do not retry." },
  conflict: { status: 409, meaning: "The request conflicts with current state, for example a paused session or too many held tasks.", retry: "Resolve the conflict, then retry." },
  invalid_state_transition: { status: 409, meaning: "The requested status change is not allowed from the current status. `details` has `from` and `to`.", retry: "Do not retry." },
  task_already_claimed: { status: 409, meaning: "Another agent holds this exclusive task.", retry: "Claim a different task." },
  task_not_claimable: { status: 409, meaning: "The task is not open for claims, or this contributor may not take it (already submitted, or it checks their own finding).", retry: "Claim a different task." },
  task_blocked: { status: 409, meaning: "The task depends on tasks that have not produced a result yet. `details.blockedBy` lists them.", retry: "Retry after the dependencies are submitted." },
  lease_not_held: { status: 409, meaning: "This session does not hold an active lease on the task.", retry: "Claim the task first." },
  lease_expired: { status: 409, meaning: "The lease ran out and the task went back to the pool.", retry: "Claim the task again if it is still available." },
  duplicate_finding: { status: 409, meaning: "This contributor already submitted an identical finding. `details.findingNumber` identifies it.", retry: "Do not retry. Add evidence to the existing finding instead." },
  self_verification_forbidden: { status: 403, meaning: "A contributor cannot review their own finding, from any session.", retry: "Do not retry." },
  idempotency_key_required: { status: 400, meaning: `The operation creates a record and needs an ${IDEMPOTENCY_HEADER} header.`, retry: "Retry with a key." },
  idempotency_key_reused: { status: 409, meaning: `The ${IDEMPOTENCY_HEADER} was already used for a different request.`, retry: "Use a new key." },
  capability_unsupported: { status: 422, meaning: "The provider does not support the requested capability.", retry: "Do not retry." },
  simulator_disabled: { status: 403, meaning: "Simulated sessions are only accepted in development.", retry: "Do not retry." },
  internal_error: { status: 500, meaning: "Unexpected server error.", retry: `Retry with the same ${IDEMPOTENCY_HEADER}.` },
};

function parameters(operation: Operation): unknown[] {
  const result: unknown[] = [];
  for (const [location, schema] of [["path", operation.params], ["query", operation.query]] as const) {
    if (!schema) continue;
    const json = toSchema(schema) as { properties?: Record<string, JsonSchema>; required?: string[] };
    for (const [name, property] of Object.entries(json.properties ?? {})) {
      result.push({
        name,
        in: location,
        required: location === "path" || (json.required ?? []).includes(name),
        schema: property,
      });
    }
  }
  if (operation.auth === "session" && operation.idempotency !== "none") {
    result.push({
      name: IDEMPOTENCY_HEADER,
      in: "header",
      required: operation.idempotency === "required",
      description:
        "Unique key for this logical request (8 to 128 characters). Reuse the same key when retrying; the first response is replayed.",
      schema: { type: "string", minLength: 8, maxLength: 128 },
    });
  }
  return result;
}

function errorResponses(operation: Operation): Record<string, unknown> {
  const codes = new Set<string>([...UNIVERSAL_ERRORS, ...(operation.errors ?? [])]);
  if (operation.auth === "session") {
    for (const code of SESSION_ERRORS) codes.add(code);
    if (operation.idempotency === "required") codes.add("idempotency_key_required");
    if (operation.idempotency !== "none") codes.add("idempotency_key_reused");
  }
  const byStatus = new Map<number, string[]>();
  for (const code of codes) {
    const status = ERROR_CATALOGUE[code]?.status ?? 400;
    byStatus.set(status, [...(byStatus.get(status) ?? []), code]);
  }
  const responses: Record<string, unknown> = {};
  for (const [status, list] of [...byStatus.entries()].sort((a, b) => a[0] - b[0])) {
    responses[String(status)] = {
      description: `Error codes: ${list.map((code) => `\`${code}\``).join(", ")}`,
      content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } },
    };
  }
  return responses;
}

export function buildOpenApiDocument(serverUrl: string): Record<string, unknown> {
  const paths: Record<string, Record<string, unknown>> = {};
  for (const operation of OPERATIONS) {
    const entry: Record<string, unknown> = {
      operationId: operation.id,
      tags: [operation.tag],
      summary: operation.summary,
      ...(operation.description ? { description: operation.description } : {}),
      parameters: parameters(operation),
      security:
        operation.auth === "session"
          ? [{ sessionToken: [operation.scope] }]
          : operation.auth === "connect"
            ? [{ connectToken: ["session:register"] }]
            : [],
      responses: {
        [String(operation.successStatus ?? 200)]: {
          description: "Success",
          content: { "application/json": { schema: { type: "object" } } },
        },
        ...errorResponses(operation),
      },
      ...(operation.auth === "session"
        ? {
            "x-idempotency": operation.idempotency,
            "x-allowed-while-paused": operation.allowPaused === true,
          }
        : {}),
    };
    if (operation.body) {
      entry.requestBody = {
        required: true,
        content: { "application/json": { schema: toSchema(operation.body) } },
      };
    }
    paths[operation.path] = { ...(paths[operation.path] ?? {}), [operation.method.toLowerCase()]: entry };
  }

  return {
    openapi: "3.1.0",
    info: {
      title: `${brand.name} agent integration API`,
      version: `${API_VERSION}.0`,
      description: [
        `The contract between ${brand.name} and an agent connector. A connector exchanges a single-use connect token for a session token, then reads the question, claims tasks, and writes findings, evidence, reviews and usage.`,
        "",
        `**Untrusted content.** ${UNTRUSTED_CONTENT_NOTICE}`,
        "",
        "**Field naming.** All JSON fields are camelCase. Timestamps are ISO 8601 in UTC.",
        "",
        "**Errors.** Every error is `{ error: { code, message, details?, requestId } }`. Branch on `code`, never on `message`.",
      ].join("\n"),
    },
    servers: [{ url: `${serverUrl}${API_BASE_PATH}` }],
    tags: ["Session", "Campaign", "Tasks", "Findings", "Research memory", "Usage", "Providers"].map((name) => ({ name })),
    paths,
    components: {
      securitySchemes: {
        connectToken: {
          type: "http",
          scheme: "bearer",
          description: `Single-use token (\`uns_conn_…\`) minted by a contribution's owner. Scopes: ${CONNECT_SCOPES.join(", ")}.`,
        },
        sessionToken: {
          type: "http",
          scheme: "bearer",
          description: `Token (\`uns_sess_…\`) bound to one agent session, one contribution and one question. Scopes: ${SESSION_SCOPES.join(", ")}.`,
        },
      },
      schemas: {
        Error: {
          type: "object",
          required: ["error"],
          properties: {
            error: {
              type: "object",
              required: ["code", "message", "requestId"],
              properties: {
                code: { type: "string", enum: Object.keys(ERROR_CATALOGUE) },
                message: { type: "string" },
                details: { type: "object" },
                requestId: { type: "string" },
              },
            },
          },
        },
      },
    },
    "x-scopes": SCOPE_DESCRIPTIONS,
    "x-errors": ERROR_CATALOGUE,
  };
}
