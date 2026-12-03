import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { user } from "./auth";
import { campaigns } from "./campaigns";
import { createdAt, id, timestamptz, updatedAt } from "./columns";
import {
  agentSessionStatus,
  contributionStatus,
  credentialKind,
  limitEnforceability,
  limitKind,
  usageMetric,
  usageProvenance,
  usageUnit,
} from "./enums";

/**
 * A person's commitment to put an agent to work on one campaign.
 *
 * Creating a contribution never implies activity: it starts in
 * `pending_connection` and only an agent session registered through the
 * integration API can move it to `active`.
 */
export const contributions = pgTable(
  "contributions",
  {
    id: id(),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id),
    userId: text("user_id")
      .notNull()
      .references(() => user.id),
    /** Provider registry key, e.g. `codex` or `claude_code`. */
    provider: text("provider").notNull(),

    limitKind: limitKind("limit_kind").notNull(),
    /** Requested research duration, when `limitKind = 'duration'`. */
    requestedMinutes: integer("requested_minutes"),
    /** Requested share of a subscription allowance, when supported. */
    requestedPercent: numeric("requested_percent", {
      precision: 5,
      scale: 2,
      mode: "number",
    }),
    /** What the platform could actually guarantee when this was created. */
    limitEnforceability: limitEnforceability("limit_enforceability").notNull(),

    status: contributionStatus("status").notNull().default("pending_connection"),
    statusReason: text("status_reason"),
    /** Whether this contribution appears on the contributor's public profile. */
    isPublic: boolean("is_public").notNull().default(true),
    isSimulated: boolean("is_simulated").notNull().default(false),
    /** Sum of recorded `active_time` usage, in seconds. */
    recordedSeconds: integer("recorded_seconds").notNull().default(0),
    /** Set once the contribution has ever been connected to an agent. */
    firstConnectedAt: timestamptz("first_connected_at"),
    /** A pending contribution lapses if no agent connects by this time. */
    connectBy: timestamptz("connect_by").notNull(),
    endedAt: timestamptz("ended_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("contributions_campaign_idx").on(t.campaignId, t.status),
    index("contributions_user_idx").on(t.userId, t.createdAt.desc()),
    index("contributions_recent_idx").on(t.campaignId, t.createdAt),
    // At most one open contribution per person per campaign.
    uniqueIndex("contributions_one_open_key")
      .on(t.userId, t.campaignId)
      .where(sql`${t.status} IN ('pending_connection', 'queued', 'active', 'paused')`),
    check(
      "contributions_limit_shape",
      sql`(${t.limitKind} = 'duration' AND ${t.requestedMinutes} IS NOT NULL AND ${t.requestedMinutes} > 0 AND ${t.requestedPercent} IS NULL)
        OR (${t.limitKind} = 'subscription_percent' AND ${t.requestedPercent} IS NOT NULL AND ${t.requestedPercent} > 0 AND ${t.requestedPercent} <= 100 AND ${t.requestedMinutes} IS NULL)`,
    ),
  ],
);

/** One connected agent run, registered through the integration API. */
export const agentSessions = pgTable(
  "agent_sessions",
  {
    id: id(),
    contributionId: uuid("contribution_id")
      .notNull()
      .references(() => contributions.id),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id),
    userId: text("user_id")
      .notNull()
      .references(() => user.id),
    provider: text("provider").notNull(),
    status: agentSessionStatus("status").notNull().default("active"),
    /** Free-form client identification supplied by the agent connector. */
    agentLabel: text("agent_label"),
    agentVersion: text("agent_version"),
    /** Provider capability flags as they were when the session registered. */
    capabilities: jsonb("capabilities").$type<Record<string, boolean>>().notNull(),
    isSimulated: boolean("is_simulated").notNull().default(false),
    lastHeartbeatAt: timestamptz("last_heartbeat_at").notNull(),
    endReason: text("end_reason"),
    summary: text("summary"),
    startedAt: timestamptz("started_at").notNull().defaultNow(),
    endedAt: timestamptz("ended_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("agent_sessions_campaign_idx").on(t.campaignId, t.status),
    index("agent_sessions_contribution_idx").on(t.contributionId),
    index("agent_sessions_heartbeat_idx").on(t.status, t.lastHeartbeatAt),
    // One live agent session per contribution.
    uniqueIndex("agent_sessions_one_live_key")
      .on(t.contributionId)
      .where(sql`${t.status} IN ('active', 'paused')`),
  ],
);

/**
 * Scoped, revocable bearer credentials for the agent integration API.
 * Only a SHA-256 hash of the token is stored.
 */
export const apiCredentials = pgTable(
  "api_credentials",
  {
    id: id(),
    kind: credentialKind("kind").notNull(),
    /** First characters of the token, kept to identify it in logs and UI. */
    tokenPrefix: text("token_prefix").notNull(),
    tokenHash: text("token_hash").notNull(),
    scopes: jsonb("scopes").$type<string[]>().notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id),
    contributionId: uuid("contribution_id")
      .notNull()
      .references(() => contributions.id),
    agentSessionId: uuid("agent_session_id").references(() => agentSessions.id),
    expiresAt: timestamptz("expires_at").notNull(),
    /** Connect tokens are single use. */
    consumedAt: timestamptz("consumed_at"),
    revokedAt: timestamptz("revoked_at"),
    revokedReason: text("revoked_reason"),
    lastUsedAt: timestamptz("last_used_at"),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("api_credentials_token_hash_key").on(t.tokenHash),
    index("api_credentials_contribution_idx").on(t.contributionId),
    index("api_credentials_session_idx").on(t.agentSessionId),
  ],
);

/** Stored responses for retried agent API requests. */
export const idempotencyKeys = pgTable(
  "idempotency_keys",
  {
    id: id(),
    agentSessionId: uuid("agent_session_id")
      .notNull()
      .references(() => agentSessions.id),
    /** Operation name, e.g. `findings.create`. */
    operation: text("operation").notNull(),
    key: text("key").notNull(),
    requestHash: text("request_hash").notNull(),
    responseStatus: integer("response_status").notNull(),
    responseBody: jsonb("response_body").$type<unknown>().notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("idempotency_keys_scope_key").on(
      t.agentSessionId,
      t.operation,
      t.key,
    ),
  ],
);

/**
 * Usage measurements. Every row carries an explicit unit and provenance; the
 * platform never converts these into money.
 */
export const usageEvents = pgTable(
  "usage_events",
  {
    id: id(),
    agentSessionId: uuid("agent_session_id")
      .notNull()
      .references(() => agentSessions.id),
    contributionId: uuid("contribution_id")
      .notNull()
      .references(() => contributions.id),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id),
    userId: text("user_id")
      .notNull()
      .references(() => user.id),
    metric: usageMetric("metric").notNull(),
    quantity: numeric("quantity", { precision: 20, scale: 4, mode: "number" }).notNull(),
    unit: usageUnit("unit").notNull(),
    provenance: usageProvenance("provenance").notNull(),
    periodStart: timestamptz("period_start").notNull(),
    periodEnd: timestamptz("period_end").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    index("usage_events_session_idx").on(t.agentSessionId, t.metric),
    index("usage_events_campaign_idx").on(t.campaignId, t.metric),
    check("usage_events_quantity_non_negative", sql`${t.quantity} >= 0`),
    check("usage_events_period_ordered", sql`${t.periodEnd} >= ${t.periodStart}`),
  ],
);
