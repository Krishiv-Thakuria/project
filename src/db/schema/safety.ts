import { sql } from "drizzle-orm";
import {
  bigint,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { user } from "./auth";
import { campaigns } from "./campaigns";
import { createdAt, id, timestamptz } from "./columns";
import { reportReason, reportStatus, reportSubject } from "./enums";

export const reports = pgTable(
  "reports",
  {
    id: id(),
    reporterId: text("reporter_id")
      .notNull()
      .references(() => user.id),
    subjectType: reportSubject("subject_type").notNull(),
    subjectId: text("subject_id").notNull(),
    /** The campaign the reported content belongs to, when there is one. */
    campaignId: uuid("campaign_id").references(() => campaigns.id),
    reason: reportReason("reason").notNull(),
    details: text("details"),
    status: reportStatus("status").notNull().default("open"),
    resolvedByUserId: text("resolved_by_user_id").references(() => user.id),
    resolutionNote: text("resolution_note"),
    resolvedAt: timestamptz("resolved_at"),
    createdAt: createdAt(),
  },
  (t) => [
    index("reports_queue_idx").on(t.status, t.createdAt),
    index("reports_subject_idx").on(t.subjectType, t.subjectId),
    // One open report per person per item; stops report flooding.
    uniqueIndex("reports_open_once_key")
      .on(t.reporterId, t.subjectType, t.subjectId)
      .where(sql`${t.status} = 'open'`),
  ],
);

export const MODERATION_ACTIONS = [
  "suspend_campaign",
  "restore_campaign",
  "archive_campaign",
  "unarchive_campaign",
  "remove_campaign",
  "remove_finding",
  "restore_finding",
  "dismiss_report",
  "action_report",
  "review_finding",
  "verify_finding",
  "reject_finding",
  "dispute_finding",
  "revoke_verification",
  "publish_breakthrough",
  "update_breakthrough",
  "dispute_breakthrough",
  "retract_breakthrough",
  "restore_breakthrough",
  "set_role",
] as const;
export type ModerationActionType = (typeof MODERATION_ACTIONS)[number];

/** A decision taken by a moderator or administrator, with its reason. */
export const moderationActions = pgTable(
  "moderation_actions",
  {
    id: id(),
    moderatorId: text("moderator_id")
      .notNull()
      .references(() => user.id),
    action: text("action").$type<ModerationActionType>().notNull(),
    subjectType: text("subject_type").notNull(),
    subjectId: text("subject_id").notNull(),
    campaignId: uuid("campaign_id").references(() => campaigns.id),
    reportId: uuid("report_id").references(() => reports.id),
    reason: text("reason").notNull(),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: createdAt(),
  },
  (t) => [
    index("moderation_actions_recent_idx").on(t.createdAt.desc()),
    index("moderation_actions_subject_idx").on(t.subjectType, t.subjectId),
  ],
);

/**
 * Append-only security trail for sensitive operations that are not moderation
 * decisions: credential issue and revocation, role changes, account changes.
 */
export const auditLog = pgTable(
  "audit_log",
  {
    id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    actorUserId: text("actor_user_id").references(() => user.id),
    action: text("action").notNull(),
    subjectType: text("subject_type").notNull(),
    subjectId: text("subject_id").notNull(),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: createdAt(),
  },
  (t) => [
    index("audit_log_recent_idx").on(t.id.desc()),
    index("audit_log_subject_idx").on(t.subjectType, t.subjectId),
  ],
);

/** Fixed-window counters for application rate limits. */
export const rateLimits = pgTable(
  "rate_limits",
  {
    key: text("key").notNull(),
    windowStart: timestamptz("window_start").notNull(),
    count: integer("count").notNull().default(0),
  },
  (t) => [
    primaryKey({ columns: [t.key, t.windowStart] }),
    index("rate_limits_window_idx").on(t.windowStart),
  ],
);
