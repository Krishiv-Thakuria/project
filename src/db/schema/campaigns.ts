import { sql, type SQL } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgSequence,
  pgTable,
  primaryKey,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { user } from "./auth";
import { createdAt, id, timestamptz, tsvector, updatedAt } from "./columns";
import {
  campaignStatus,
  researchStatus,
  type VerificationMethod,
} from "./enums";

/**
 * Reference data. Each category carries the verification standard used to
 * decide when a finding may be marked verified in that domain.
 */
export const categories = pgTable(
  "categories",
  {
    id: id(),
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    description: text("description").notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
    /** Review methods accepted as grounds for `verified` in this domain. */
    acceptedMethods: jsonb("accepted_methods")
      .$type<VerificationMethod[]>()
      .notNull(),
    /** Independent corroborations required before a moderator may verify. */
    minIndependentCorroborations: integer("min_independent_corroborations")
      .notNull()
      .default(1),
    verificationGuidance: text("verification_guidance").notNull(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("categories_slug_key").on(t.slug)],
);

/** Source of public question numbers. Drafts do not consume a number. */
export const campaignNumberSeq = pgSequence("campaign_number_seq", {
  startWith: 1,
  increment: 1,
});

/** A research question. "Campaign" is the internal name. */
export const campaigns = pgTable(
  "campaigns",
  {
    id: id(),
    /** Public identifier, assigned at publication (shown as Q-42). */
    number: integer("number"),
    slug: text("slug"),
    ownerId: text("owner_id")
      .notNull()
      .references(() => user.id),
    categoryId: uuid("category_id").references(() => categories.id),

    title: text("title").notNull().default(""),
    description: text("description").notNull().default(""),
    whyItMatters: text("why_it_matters"),
    knownSoFar: text("known_so_far"),
    previousAttempts: text("previous_attempts"),
    suggestedApproaches: text("suggested_approaches"),
    successCriteria: text("success_criteria"),
    /** Optional research-time goal. A resource target, never a progress measure. */
    goalResearchMinutes: integer("goal_research_minutes"),
    /** Source links as typed while drafting; moved to `sources` at publication. */
    draftSources: jsonb("draft_sources")
      .$type<{ url: string; title: string }[]>()
      .notNull()
      .default([]),

    status: campaignStatus("status").notNull().default("draft"),
    researchStatus: researchStatus("research_status").notNull().default("open"),
    /** Content authored by demo accounts or produced by the simulator. */
    isDemo: boolean("is_demo").notNull().default(false),

    // Denormalised counters, maintained transactionally by the domain layer.
    upvoteCount: integer("upvote_count").notNull().default(0),
    followerCount: integer("follower_count").notNull().default(0),
    contributorCount: integer("contributor_count").notNull().default(0),
    findingCount: integer("finding_count").notNull().default(0),
    verifiedFindingCount: integer("verified_finding_count").notNull().default(0),
    completedTaskCount: integer("completed_task_count").notNull().default(0),
    recordedSeconds: bigint("recorded_seconds", { mode: "number" })
      .notNull()
      .default(0),

    // Per-campaign sequences for human-readable task and finding numbers.
    nextTaskNumber: integer("next_task_number").notNull().default(1),
    nextFindingNumber: integer("next_finding_number").notNull().default(1),

    publishedAt: timestamptz("published_at"),
    lastActivityAt: timestamptz("last_activity_at"),
    editedAt: timestamptz("edited_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),

    searchVector: tsvector("search_vector").generatedAlwaysAs(
      (): SQL => sql`
        setweight(to_tsvector('english', coalesce(${campaigns.title}, '')), 'A') ||
        setweight(to_tsvector('english', coalesce(${campaigns.description}, '')), 'B') ||
        setweight(to_tsvector('english',
          coalesce(${campaigns.whyItMatters}, '') || ' ' ||
          coalesce(${campaigns.knownSoFar}, '') || ' ' ||
          coalesce(${campaigns.suggestedApproaches}, '') || ' ' ||
          coalesce(${campaigns.successCriteria}, '')), 'C')`,
    ),
  },
  (t) => [
    uniqueIndex("campaigns_number_key").on(t.number),
    index("campaigns_owner_idx").on(t.ownerId),
    index("campaigns_feed_new_idx").on(t.status, t.publishedAt.desc()),
    index("campaigns_feed_top_idx").on(t.status, t.upvoteCount.desc()),
    index("campaigns_feed_active_idx").on(t.status, t.lastActivityAt.desc()),
    index("campaigns_category_idx").on(t.categoryId, t.status),
    index("campaigns_search_idx").using("gin", t.searchVector),
    index("campaigns_title_trgm_idx").using("gin", sql`${t.title} gin_trgm_ops`),
    check("campaigns_counters_non_negative", sql`
      ${t.upvoteCount} >= 0 AND ${t.followerCount} >= 0 AND ${t.contributorCount} >= 0
      AND ${t.findingCount} >= 0 AND ${t.verifiedFindingCount} >= 0
      AND ${t.completedTaskCount} >= 0 AND ${t.recordedSeconds} >= 0`),
    check(
      "campaigns_published_has_identity",
      sql`${t.status} = 'draft' OR (${t.number} IS NOT NULL AND ${t.slug} IS NOT NULL AND ${t.categoryId} IS NOT NULL)`,
    ),
  ],
);

/** Snapshot of the public text each time a published campaign is edited. */
export const campaignRevisions = pgTable(
  "campaign_revisions",
  {
    id: id(),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id),
    editorId: text("editor_id")
      .notNull()
      .references(() => user.id),
    snapshot: jsonb("snapshot").$type<Record<string, unknown>>().notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("campaign_revisions_campaign_idx").on(t.campaignId, t.createdAt)],
);

export const campaignVotes = pgTable(
  "campaign_votes",
  {
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.campaignId, t.userId] }),
    index("campaign_votes_recent_idx").on(t.campaignId, t.createdAt),
    index("campaign_votes_user_idx").on(t.userId),
  ],
);

export const campaignFollowers = pgTable(
  "campaign_followers",
  {
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.campaignId, t.userId] }),
    index("campaign_followers_user_idx").on(t.userId),
  ],
);
