import { sql, type SQL } from "drizzle-orm";
import {
  bigint,
  boolean,
  index,
  jsonb,
  pgTable,
  primaryKey,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { user } from "./auth";
import { campaigns } from "./campaigns";
import { createdAt, id, timestamptz, tsvector, updatedAt } from "./columns";
import { agentSessions } from "./contributions";
import {
  acknowledgmentRole,
  breakthroughStatus,
  notificationType,
} from "./enums";
import { findings } from "./research";

/** Activity event types. Kept as text so new types need no migration. */
export const ACTIVITY_TYPES = [
  "campaign_published",
  "campaign_updated",
  "contributor_joined",
  "session_started",
  "session_ended",
  "task_created",
  "task_proposed",
  "task_claimed",
  "task_submitted",
  "task_reviewed",
  "task_failed",
  "lease_expired",
  "finding_submitted",
  "hypothesis_proposed",
  "evidence_added",
  "failed_attempt_recorded",
  "verification_completed",
  "finding_status_changed",
  "summary_published",
  "goal_reached",
  "breakthrough_published",
  "breakthrough_updated",
] as const;
export type ActivityType = (typeof ACTIVITY_TYPES)[number];

export type ActivitySubjectType =
  | "campaign"
  | "contribution"
  | "session"
  | "task"
  | "finding"
  | "verification"
  | "failed_attempt"
  | "summary"
  | "breakthrough";

/**
 * Persistent, append-only activity log. The identity column is the cursor
 * used by the realtime stream.
 */
export const activityEvents = pgTable(
  "activity_events",
  {
    id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id),
    type: text("type").$type<ActivityType>().notNull(),
    actorUserId: text("actor_user_id").references(() => user.id),
    actorSessionId: uuid("actor_session_id").references(() => agentSessions.id),
    /** When false the actor is shown as an anonymous contributor. */
    actorPublic: boolean("actor_public").notNull().default(true),
    subjectType: text("subject_type").$type<ActivitySubjectType>().notNull(),
    subjectId: text("subject_id").notNull(),
    /** Human-readable description, written when the event is recorded. */
    summary: text("summary").notNull(),
    /** Small structured payload: numbers, titles, provider, status changes. */
    data: jsonb("data").$type<Record<string, string | number | boolean | null>>().notNull().default({}),
    isSimulated: boolean("is_simulated").notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [
    index("activity_events_campaign_idx").on(t.campaignId, t.id.desc()),
    index("activity_events_recent_idx").on(t.campaignId, t.createdAt),
    index("activity_events_global_idx").on(t.id.desc()),
  ],
);

export const breakthroughs = pgTable(
  "breakthroughs",
  {
    id: id(),
    slug: text("slug").notNull(),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id),
    headline: text("headline").notNull(),
    /** Accessible explanation of the discovery. */
    explanation: text("explanation").notNull(),
    whyItMatters: text("why_it_matters").notNull(),
    evidenceSummary: text("evidence_summary").notNull(),
    verificationMethodology: text("verification_methodology").notNull(),
    status: breakthroughStatus("status").notNull().default("draft"),
    /** Public note shown when the breakthrough is disputed or retracted. */
    statusNote: text("status_note"),
    isSimulated: boolean("is_simulated").notNull().default(false),
    createdByUserId: text("created_by_user_id")
      .notNull()
      .references(() => user.id),
    publishedByUserId: text("published_by_user_id").references(() => user.id),
    publishedAt: timestamptz("published_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),

    searchVector: tsvector("search_vector").generatedAlwaysAs(
      (): SQL => sql`
        setweight(to_tsvector('english', coalesce(${breakthroughs.headline}, '')), 'A') ||
        setweight(to_tsvector('english', coalesce(${breakthroughs.explanation}, '') || ' ' || coalesce(${breakthroughs.whyItMatters}, '')), 'B')`,
    ),
  },
  (t) => [
    uniqueIndex("breakthroughs_slug_key").on(t.slug),
    index("breakthroughs_feed_idx").on(t.status, t.publishedAt.desc()),
    index("breakthroughs_campaign_idx").on(t.campaignId),
    index("breakthroughs_search_idx").using("gin", t.searchVector),
  ],
);

/** The verified findings a breakthrough rests on. */
export const breakthroughFindings = pgTable(
  "breakthrough_findings",
  {
    breakthroughId: uuid("breakthrough_id")
      .notNull()
      .references(() => breakthroughs.id, { onDelete: "cascade" }),
    findingId: uuid("finding_id")
      .notNull()
      .references(() => findings.id),
  },
  (t) => [primaryKey({ columns: [t.breakthroughId, t.findingId] })],
);

/**
 * Named credit on a breakthrough. The role states what kind of contribution
 * it was: contributing resources is not the same as authoring a finding.
 */
export const contributorAcknowledgments = pgTable(
  "contributor_acknowledgments",
  {
    id: id(),
    breakthroughId: uuid("breakthrough_id")
      .notNull()
      .references(() => breakthroughs.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id),
    role: acknowledgmentRole("role").notNull(),
    note: text("note"),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("contributor_acknowledgments_key").on(
      t.breakthroughId,
      t.userId,
      t.role,
    ),
    index("contributor_acknowledgments_user_idx").on(t.userId),
  ],
);

export const notifications = pgTable(
  "notifications",
  {
    id: id(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    type: notificationType("type").notNull(),
    campaignId: uuid("campaign_id").references(() => campaigns.id),
    title: text("title").notNull(),
    body: text("body"),
    /** Same-origin path to the relevant content. */
    url: text("url").notNull(),
    readAt: timestamptz("read_at"),
    createdAt: createdAt(),
  },
  (t) => [
    index("notifications_user_idx").on(t.userId, t.createdAt.desc()),
    index("notifications_unread_idx").on(t.userId).where(sql`${t.readAt} IS NULL`),
  ],
);
