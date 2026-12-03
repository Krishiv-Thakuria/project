import { sql, type SQL } from "drizzle-orm";
import {
  type AnyPgColumn,
  boolean,
  check,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { user } from "./auth";
import { campaigns } from "./campaigns";
import { createdAt, id, timestamptz, tsvector, updatedAt } from "./columns";
import { agentSessions, contributions } from "./contributions";
import {
  artifactKind,
  claimMode,
  evidenceKind,
  evidenceStance,
  findingRelation,
  findingStatus,
  leaseStatus,
  reviewerKind,
  sourceType,
  taskApproval,
  taskKind,
  taskStatus,
  verificationMethod,
  verificationOutcome,
} from "./enums";

// ---------------------------------------------------------------------------
// Research graph: directions, tasks, subtasks, dependencies and leases
// ---------------------------------------------------------------------------

export const researchTasks = pgTable(
  "research_tasks",
  {
    id: id(),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id),
    /** Per-campaign number, shown as T-7. */
    number: integer("number").notNull(),
    parentTaskId: uuid("parent_task_id").references(
      (): AnyPgColumn => researchTasks.id,
    ),
    kind: taskKind("kind").notNull().default("task"),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    /** What a submission must contain to be accepted. */
    acceptanceCriteria: text("acceptance_criteria"),
    status: taskStatus("status").notNull().default("available"),
    /** Agent-proposed tasks stay `proposed` until an owner or moderator approves. */
    approval: taskApproval("approval").notNull().default("approved"),
    priority: integer("priority").notNull().default(50),

    /**
     * `exclusive`: one agent at a time, which prevents accidental duplicate work.
     * `replicated`: several independent contributors on purpose.
     */
    claimMode: claimMode("claim_mode").notNull().default("exclusive"),
    /** Independent submissions wanted. Always 1 for exclusive tasks. */
    requiredSubmissions: integer("required_submissions").notNull().default(1),
    /** For verification and replication tasks: the finding being checked. */
    targetFindingId: uuid("target_finding_id").references(
      (): AnyPgColumn => findings.id,
    ),

    leaseSeconds: integer("lease_seconds").notNull().default(900),
    attemptCount: integer("attempt_count").notNull().default(0),
    maxAttempts: integer("max_attempts").notNull().default(5),

    createdByUserId: text("created_by_user_id").references(() => user.id),
    proposedBySessionId: uuid("proposed_by_session_id").references(
      () => agentSessions.id,
    ),
    isSimulated: boolean("is_simulated").notNull().default(false),
    reviewNote: text("review_note"),
    reviewedByUserId: text("reviewed_by_user_id").references(() => user.id),
    submittedAt: timestamptz("submitted_at"),
    completedAt: timestamptz("completed_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("research_tasks_number_key").on(t.campaignId, t.number),
    index("research_tasks_claimable_idx").on(
      t.campaignId,
      t.status,
      t.approval,
      t.priority.desc(),
    ),
    index("research_tasks_parent_idx").on(t.parentTaskId),
    index("research_tasks_target_finding_idx").on(t.targetFindingId),
    check("research_tasks_priority_range", sql`${t.priority} BETWEEN 0 AND 100`),
    check("research_tasks_lease_range", sql`${t.leaseSeconds} BETWEEN 60 AND 86400`),
    check(
      "research_tasks_submissions_shape",
      sql`(${t.claimMode} = 'exclusive' AND ${t.requiredSubmissions} = 1)
        OR (${t.claimMode} = 'replicated' AND ${t.requiredSubmissions} BETWEEN 2 AND 20)`,
    ),
    check("research_tasks_not_own_parent", sql`${t.parentTaskId} IS NULL OR ${t.parentTaskId} <> ${t.id}`),
  ],
);

/** `taskId` cannot be claimed until `dependsOnTaskId` has produced a result. */
export const taskDependencies = pgTable(
  "task_dependencies",
  {
    taskId: uuid("task_id")
      .notNull()
      .references(() => researchTasks.id, { onDelete: "cascade" }),
    dependsOnTaskId: uuid("depends_on_task_id")
      .notNull()
      .references(() => researchTasks.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.taskId, t.dependsOnTaskId] }),
    index("task_dependencies_reverse_idx").on(t.dependsOnTaskId),
    check("task_dependencies_not_self", sql`${t.taskId} <> ${t.dependsOnTaskId}`),
  ],
);

/**
 * A time-limited claim on a task. History is kept; only `active` rows hold
 * the task. The partial unique indexes are the last line of defence against
 * two agents holding the same exclusive task.
 */
export const taskLeases = pgTable(
  "task_leases",
  {
    id: id(),
    taskId: uuid("task_id")
      .notNull()
      .references(() => researchTasks.id),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id),
    agentSessionId: uuid("agent_session_id")
      .notNull()
      .references(() => agentSessions.id),
    contributionId: uuid("contribution_id")
      .notNull()
      .references(() => contributions.id),
    userId: text("user_id")
      .notNull()
      .references(() => user.id),
    status: leaseStatus("status").notNull().default("active"),
    /** Copied from the task so exclusivity can be enforced by an index. */
    exclusive: boolean("exclusive").notNull(),
    claimedAt: timestamptz("claimed_at").notNull().defaultNow(),
    startedAt: timestamptz("started_at"),
    expiresAt: timestamptz("expires_at").notNull(),
    lastRenewedAt: timestamptz("last_renewed_at"),
    renewCount: integer("renew_count").notNull().default(0),
    endedAt: timestamptz("ended_at"),
    endReason: text("end_reason"),
  },
  (t) => [
    uniqueIndex("task_leases_exclusive_active_key")
      .on(t.taskId)
      .where(sql`${t.status} = 'active' AND ${t.exclusive}`),
    uniqueIndex("task_leases_session_active_key")
      .on(t.taskId, t.agentSessionId)
      .where(sql`${t.status} = 'active'`),
    // Independent replication means distinct people, not distinct sessions.
    uniqueIndex("task_leases_user_once_key")
      .on(t.taskId, t.userId)
      .where(sql`${t.status} IN ('active', 'completed')`),
    index("task_leases_expiry_idx").on(t.status, t.expiresAt),
    index("task_leases_session_idx").on(t.agentSessionId, t.status),
  ],
);

/** The result an agent hands in for a lease. One per lease. */
export const taskSubmissions = pgTable(
  "task_submissions",
  {
    id: id(),
    taskId: uuid("task_id")
      .notNull()
      .references(() => researchTasks.id),
    leaseId: uuid("lease_id")
      .notNull()
      .references(() => taskLeases.id),
    agentSessionId: uuid("agent_session_id")
      .notNull()
      .references(() => agentSessions.id),
    userId: text("user_id")
      .notNull()
      .references(() => user.id),
    summary: text("summary").notNull(),
    details: text("details"),
    isSimulated: boolean("is_simulated").notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("task_submissions_lease_key").on(t.leaseId),
    index("task_submissions_task_idx").on(t.taskId),
  ],
);

// ---------------------------------------------------------------------------
// Shared research memory
// ---------------------------------------------------------------------------

export const findings = pgTable(
  "findings",
  {
    id: id(),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id),
    /** Per-campaign number, shown as F-3. */
    number: integer("number").notNull(),
    title: text("title").notNull(),
    summary: text("summary").notNull(),
    /** Detailed explanation. Plain text, rendered through the safe formatter. */
    body: text("body").notNull().default(""),
    methodology: text("methodology"),
    status: findingStatus("status").notNull().default("submitted"),

    // Provenance
    taskId: uuid("task_id").references((): AnyPgColumn => researchTasks.id),
    authorUserId: text("author_user_id")
      .notNull()
      .references(() => user.id),
    agentSessionId: uuid("agent_session_id").references(() => agentSessions.id),
    contributionId: uuid("contribution_id").references(() => contributions.id),
    provider: text("provider"),
    isSimulated: boolean("is_simulated").notNull().default(false),

    /** SHA-256 of the normalised title and summary, for exact-match detection. */
    contentHash: text("content_hash").notNull(),
    /** Set when similarity detection suspects an accidental duplicate. */
    possibleDuplicateOfId: uuid("possible_duplicate_of_id").references(
      (): AnyPgColumn => findings.id,
    ),

    /** Moderation removal. The row is retained for the audit trail. */
    removedAt: timestamptz("removed_at"),
    removedReason: text("removed_reason"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),

    searchVector: tsvector("search_vector").generatedAlwaysAs(
      (): SQL => sql`
        setweight(to_tsvector('english', coalesce(${findings.title}, '')), 'A') ||
        setweight(to_tsvector('english', coalesce(${findings.summary}, '')), 'B') ||
        setweight(to_tsvector('english', coalesce(${findings.body}, '') || ' ' || coalesce(${findings.methodology}, '')), 'C')`,
    ),
  },
  (t) => [
    uniqueIndex("findings_number_key").on(t.campaignId, t.number),
    index("findings_campaign_idx").on(t.campaignId, t.status, t.createdAt.desc()),
    index("findings_recent_idx").on(t.campaignId, t.createdAt),
    index("findings_author_idx").on(t.authorUserId),
    index("findings_task_idx").on(t.taskId),
    index("findings_hash_idx").on(t.campaignId, t.contentHash),
    index("findings_search_idx").using("gin", t.searchVector),
    index("findings_title_trgm_idx").using("gin", sql`${t.title} gin_trgm_ops`),
  ],
);

/** Directed links so later work can explicitly build on earlier work. */
export const findingRelations = pgTable(
  "finding_relations",
  {
    fromFindingId: uuid("from_finding_id")
      .notNull()
      .references(() => findings.id),
    toFindingId: uuid("to_finding_id")
      .notNull()
      .references(() => findings.id),
    relation: findingRelation("relation").notNull(),
    note: text("note"),
    createdByUserId: text("created_by_user_id").references(() => user.id),
    createdBySessionId: uuid("created_by_session_id").references(
      () => agentSessions.id,
    ),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.fromFindingId, t.toFindingId, t.relation] }),
    index("finding_relations_reverse_idx").on(t.toFindingId),
    check("finding_relations_not_self", sql`${t.fromFindingId} <> ${t.toFindingId}`),
  ],
);

/** A reference work: paper, archive record, dataset, repository. */
export const sources = pgTable(
  "sources",
  {
    id: id(),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id),
    url: text("url").notNull(),
    title: text("title").notNull(),
    note: text("note"),
    type: sourceType("type").notNull().default("other"),
    /** `owner` links come from the campaign form; `research` from contributors. */
    origin: text("origin").$type<"owner" | "research">().notNull().default("research"),
    addedByUserId: text("added_by_user_id").references(() => user.id),
    addedBySessionId: uuid("added_by_session_id").references(() => agentSessions.id),
    isSimulated: boolean("is_simulated").notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("sources_campaign_url_key").on(t.campaignId, t.url),
    index("sources_campaign_idx").on(t.campaignId, t.origin),
  ],
);

/** Text artifacts or external links. Never executed, never rendered as HTML. */
export const researchArtifacts = pgTable(
  "research_artifacts",
  {
    id: id(),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id),
    taskId: uuid("task_id").references(() => researchTasks.id),
    findingId: uuid("finding_id").references(() => findings.id),
    kind: artifactKind("kind").notNull().default("other"),
    title: text("title").notNull(),
    description: text("description"),
    /** Inline plain-text content, size-capped by the domain layer. */
    contentText: text("content_text"),
    externalUrl: text("external_url"),
    sha256: text("sha256"),
    sizeBytes: integer("size_bytes").notNull().default(0),
    addedByUserId: text("added_by_user_id")
      .notNull()
      .references(() => user.id),
    addedBySessionId: uuid("added_by_session_id").references(() => agentSessions.id),
    isSimulated: boolean("is_simulated").notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [
    index("research_artifacts_campaign_idx").on(t.campaignId),
    index("research_artifacts_finding_idx").on(t.findingId),
    check(
      "research_artifacts_has_content",
      sql`${t.contentText} IS NOT NULL OR ${t.externalUrl} IS NOT NULL`,
    ),
  ],
);

/** Approaches that did not work. Preserved because dead ends are knowledge. */
export const failedAttempts = pgTable(
  "failed_attempts",
  {
    id: id(),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id),
    taskId: uuid("task_id").references(() => researchTasks.id),
    title: text("title").notNull(),
    approach: text("approach").notNull(),
    outcome: text("outcome").notNull(),
    lessons: text("lessons"),
    authorUserId: text("author_user_id")
      .notNull()
      .references(() => user.id),
    agentSessionId: uuid("agent_session_id").references(() => agentSessions.id),
    provider: text("provider"),
    isSimulated: boolean("is_simulated").notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [
    index("failed_attempts_campaign_idx").on(t.campaignId, t.createdAt.desc()),
    index("failed_attempts_task_idx").on(t.taskId),
  ],
);

/** Versioned plain-language summaries of where the research stands. */
export const researchSummaries = pgTable(
  "research_summaries",
  {
    id: id(),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id),
    /** Optional: summary of one research direction rather than the campaign. */
    taskId: uuid("task_id").references(() => researchTasks.id),
    body: text("body").notNull(),
    authorUserId: text("author_user_id")
      .notNull()
      .references(() => user.id),
    agentSessionId: uuid("agent_session_id").references(() => agentSessions.id),
    supersedesId: uuid("supersedes_id").references(
      (): AnyPgColumn => researchSummaries.id,
    ),
    isSimulated: boolean("is_simulated").notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [index("research_summaries_campaign_idx").on(t.campaignId, t.createdAt.desc())],
);

// ---------------------------------------------------------------------------
// Verification and integrity
// ---------------------------------------------------------------------------

/**
 * An independent review of a finding. Append-only: outcomes are never edited,
 * later reviews are added alongside earlier ones.
 */
export const verificationRecords = pgTable(
  "verification_records",
  {
    id: id(),
    findingId: uuid("finding_id")
      .notNull()
      .references(() => findings.id),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id),
    reviewerUserId: text("reviewer_user_id")
      .notNull()
      .references(() => user.id),
    reviewerSessionId: uuid("reviewer_session_id").references(() => agentSessions.id),
    reviewerKind: reviewerKind("reviewer_kind").notNull(),
    method: verificationMethod("method").notNull(),
    outcome: verificationOutcome("outcome").notNull(),
    comments: text("comments").notNull(),
    /** The task this review fulfilled, if it came from a verification task. */
    taskId: uuid("task_id").references(() => researchTasks.id),
    isSimulated: boolean("is_simulated").notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [
    index("verification_records_finding_idx").on(t.findingId, t.createdAt),
    index("verification_records_reviewer_idx").on(t.reviewerUserId),
  ],
);

/** Evidence attached to a finding, a failed attempt or a verification record. */
export const evidence = pgTable(
  "evidence",
  {
    id: id(),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => campaigns.id),
    findingId: uuid("finding_id").references(() => findings.id),
    verificationId: uuid("verification_id").references(() => verificationRecords.id),
    kind: evidenceKind("kind").notNull().default("other"),
    stance: evidenceStance("stance").notNull().default("supports"),
    description: text("description").notNull(),
    excerpt: text("excerpt"),
    sourceId: uuid("source_id").references(() => sources.id),
    artifactId: uuid("artifact_id").references(() => researchArtifacts.id),
    addedByUserId: text("added_by_user_id")
      .notNull()
      .references(() => user.id),
    addedBySessionId: uuid("added_by_session_id").references(() => agentSessions.id),
    isSimulated: boolean("is_simulated").notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [
    index("evidence_finding_idx").on(t.findingId),
    index("evidence_verification_idx").on(t.verificationId),
    check(
      "evidence_has_subject",
      sql`${t.findingId} IS NOT NULL OR ${t.verificationId} IS NOT NULL`,
    ),
  ],
);

/** Every status change of a finding, including disputes and revocations. */
export const findingStatusHistory = pgTable(
  "finding_status_history",
  {
    id: id(),
    findingId: uuid("finding_id")
      .notNull()
      .references(() => findings.id),
    fromStatus: findingStatus("from_status"),
    toStatus: findingStatus("to_status").notNull(),
    actorUserId: text("actor_user_id").references(() => user.id),
    actorSessionId: uuid("actor_session_id").references(() => agentSessions.id),
    verificationRecordId: uuid("verification_record_id").references(
      () => verificationRecords.id,
    ),
    reason: text("reason"),
    createdAt: createdAt(),
  },
  (t) => [index("finding_status_history_finding_idx").on(t.findingId, t.createdAt)],
);
