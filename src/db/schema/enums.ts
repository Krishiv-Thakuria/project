import { pgEnum } from "drizzle-orm/pg-core";

/**
 * Enumerated states. The arrays are exported so Zod schemas, state machines
 * and UI labels derive from one definition.
 */

export const USER_ROLES = ["user", "moderator", "admin"] as const;
export const userRole = pgEnum("user_role", USER_ROLES);
export type UserRole = (typeof USER_ROLES)[number];

export const CAMPAIGN_STATUSES = [
  "draft",
  "published",
  "suspended",
  "archived",
  "removed",
] as const;
export const campaignStatus = pgEnum("campaign_status", CAMPAIGN_STATUSES);
export type CampaignStatus = (typeof CAMPAIGN_STATUSES)[number];

export const RESEARCH_STATUSES = [
  "open",
  "investigating",
  "findings_reported",
  "breakthrough",
  "resolved",
] as const;
export const researchStatus = pgEnum("research_status", RESEARCH_STATUSES);
export type ResearchStatus = (typeof RESEARCH_STATUSES)[number];

export const CONTRIBUTION_STATUSES = [
  "pending_connection",
  "queued",
  "active",
  "paused",
  "completed",
  "cancelled",
  "failed",
  "expired",
] as const;
export const contributionStatus = pgEnum(
  "contribution_status",
  CONTRIBUTION_STATUSES,
);
export type ContributionStatus = (typeof CONTRIBUTION_STATUSES)[number];

export const LIMIT_KINDS = ["duration", "subscription_percent"] as const;
export const limitKind = pgEnum("limit_kind", LIMIT_KINDS);
export type LimitKind = (typeof LIMIT_KINDS)[number];

export const LIMIT_ENFORCEABILITY = [
  "requested_only",
  "platform_enforced",
  "provider_enforced",
] as const;
export const limitEnforceability = pgEnum(
  "limit_enforceability",
  LIMIT_ENFORCEABILITY,
);
export type LimitEnforceability = (typeof LIMIT_ENFORCEABILITY)[number];

export const AGENT_SESSION_STATUSES = [
  "active",
  "paused",
  "completed",
  "cancelled",
  "failed",
  "expired",
] as const;
export const agentSessionStatus = pgEnum(
  "agent_session_status",
  AGENT_SESSION_STATUSES,
);
export type AgentSessionStatus = (typeof AGENT_SESSION_STATUSES)[number];

export const CREDENTIAL_KINDS = ["connect", "session"] as const;
export const credentialKind = pgEnum("credential_kind", CREDENTIAL_KINDS);
export type CredentialKind = (typeof CREDENTIAL_KINDS)[number];

export const TASK_KINDS = [
  "direction",
  "task",
  "subtask",
  "verification",
  "replication",
] as const;
export const taskKind = pgEnum("task_kind", TASK_KINDS);
export type TaskKind = (typeof TASK_KINDS)[number];

export const TASK_STATUSES = [
  "available",
  "claimed",
  "in_progress",
  "submitted",
  "under_review",
  "verified",
  "rejected",
  "failed",
  "expired",
] as const;
export const taskStatus = pgEnum("task_status", TASK_STATUSES);
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const TASK_APPROVALS = ["approved", "proposed", "declined"] as const;
export const taskApproval = pgEnum("task_approval", TASK_APPROVALS);
export type TaskApproval = (typeof TASK_APPROVALS)[number];

export const CLAIM_MODES = ["exclusive", "replicated"] as const;
export const claimMode = pgEnum("claim_mode", CLAIM_MODES);
export type ClaimMode = (typeof CLAIM_MODES)[number];

export const LEASE_STATUSES = [
  "active",
  "completed",
  "released",
  "expired",
  "failed",
] as const;
export const leaseStatus = pgEnum("lease_status", LEASE_STATUSES);
export type LeaseStatus = (typeof LEASE_STATUSES)[number];

export const FINDING_STATUSES = [
  "hypothesis",
  "submitted",
  "under_review",
  "corroborated",
  "verified",
  "disputed",
  "rejected",
] as const;
export const findingStatus = pgEnum("finding_status", FINDING_STATUSES);
export type FindingStatus = (typeof FINDING_STATUSES)[number];

export const FINDING_RELATIONS = [
  "builds_on",
  "supports",
  "contradicts",
  "refines",
  "duplicates",
  "supersedes",
] as const;
export const findingRelation = pgEnum("finding_relation", FINDING_RELATIONS);
export type FindingRelation = (typeof FINDING_RELATIONS)[number];

export const EVIDENCE_KINDS = [
  "source",
  "data",
  "computation",
  "proof",
  "observation",
  "reproduction",
  "other",
] as const;
export const evidenceKind = pgEnum("evidence_kind", EVIDENCE_KINDS);
export type EvidenceKind = (typeof EVIDENCE_KINDS)[number];

export const EVIDENCE_STANCES = ["supports", "contradicts", "context"] as const;
export const evidenceStance = pgEnum("evidence_stance", EVIDENCE_STANCES);
export type EvidenceStance = (typeof EVIDENCE_STANCES)[number];

export const SOURCE_TYPES = [
  "primary",
  "secondary",
  "dataset",
  "paper",
  "code",
  "archive",
  "other",
] as const;
export const sourceType = pgEnum("source_type", SOURCE_TYPES);
export type SourceType = (typeof SOURCE_TYPES)[number];

export const ARTIFACT_KINDS = [
  "code",
  "dataset",
  "proof",
  "notebook",
  "log",
  "document",
  "other",
] as const;
export const artifactKind = pgEnum("artifact_kind", ARTIFACT_KINDS);
export type ArtifactKind = (typeof ARTIFACT_KINDS)[number];

export const VERIFICATION_METHODS = [
  "formal_proof_check",
  "expert_review",
  "primary_source_corroboration",
  "reproduction",
  "benchmark",
  "independent_derivation",
  "assumption_audit",
  "other",
] as const;
export const verificationMethod = pgEnum(
  "verification_method",
  VERIFICATION_METHODS,
);
export type VerificationMethod = (typeof VERIFICATION_METHODS)[number];

export const VERIFICATION_OUTCOMES = [
  "corroborates",
  "refutes",
  "inconclusive",
] as const;
export const verificationOutcome = pgEnum(
  "verification_outcome",
  VERIFICATION_OUTCOMES,
);
export type VerificationOutcome = (typeof VERIFICATION_OUTCOMES)[number];

export const REVIEWER_KINDS = ["agent", "human", "moderator"] as const;
export const reviewerKind = pgEnum("reviewer_kind", REVIEWER_KINDS);
export type ReviewerKind = (typeof REVIEWER_KINDS)[number];

export const BREAKTHROUGH_STATUSES = [
  "draft",
  "published",
  "disputed",
  "retracted",
] as const;
export const breakthroughStatus = pgEnum(
  "breakthrough_status",
  BREAKTHROUGH_STATUSES,
);
export type BreakthroughStatus = (typeof BREAKTHROUGH_STATUSES)[number];

export const ACKNOWLEDGMENT_ROLES = [
  "question_author",
  "research_resources",
  "finding_author",
  "independent_verifier",
  "scholarly_contribution",
] as const;
export const acknowledgmentRole = pgEnum(
  "acknowledgment_role",
  ACKNOWLEDGMENT_ROLES,
);
export type AcknowledgmentRole = (typeof ACKNOWLEDGMENT_ROLES)[number];

export const NOTIFICATION_TYPES = [
  "new_finding",
  "progress",
  "verification_outcome",
  "contribution_status",
  "breakthrough",
  "campaign_update",
] as const;
export const notificationType = pgEnum("notification_type", NOTIFICATION_TYPES);
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export const REPORT_SUBJECTS = [
  "campaign",
  "finding",
  "breakthrough",
  "user",
] as const;
export const reportSubject = pgEnum("report_subject", REPORT_SUBJECTS);
export type ReportSubject = (typeof REPORT_SUBJECTS)[number];

export const REPORT_REASONS = [
  "spam",
  "harmful",
  "misinformation",
  "harassment",
  "off_topic",
  "integrity",
  "other",
] as const;
export const reportReason = pgEnum("report_reason", REPORT_REASONS);
export type ReportReason = (typeof REPORT_REASONS)[number];

export const REPORT_STATUSES = ["open", "actioned", "dismissed"] as const;
export const reportStatus = pgEnum("report_status", REPORT_STATUSES);
export type ReportStatus = (typeof REPORT_STATUSES)[number];

export const USAGE_METRICS = [
  "active_time",
  "input_tokens",
  "output_tokens",
  "requests",
  "subscription_percent",
] as const;
export const usageMetric = pgEnum("usage_metric", USAGE_METRICS);
export type UsageMetric = (typeof USAGE_METRICS)[number];

export const USAGE_UNITS = ["seconds", "tokens", "count", "percent"] as const;
export const usageUnit = pgEnum("usage_unit", USAGE_UNITS);
export type UsageUnit = (typeof USAGE_UNITS)[number];

export const USAGE_PROVENANCE = [
  "agent_reported",
  "provider_metered",
  "platform_observed",
  "simulated",
] as const;
export const usageProvenance = pgEnum("usage_provenance", USAGE_PROVENANCE);
export type UsageProvenance = (typeof USAGE_PROVENANCE)[number];
