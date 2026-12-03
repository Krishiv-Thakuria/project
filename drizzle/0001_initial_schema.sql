CREATE TYPE "public"."acknowledgment_role" AS ENUM('question_author', 'research_resources', 'finding_author', 'independent_verifier', 'scholarly_contribution');--> statement-breakpoint
CREATE TYPE "public"."agent_session_status" AS ENUM('active', 'paused', 'completed', 'cancelled', 'failed', 'expired');--> statement-breakpoint
CREATE TYPE "public"."artifact_kind" AS ENUM('code', 'dataset', 'proof', 'notebook', 'log', 'document', 'other');--> statement-breakpoint
CREATE TYPE "public"."breakthrough_status" AS ENUM('draft', 'published', 'disputed', 'retracted');--> statement-breakpoint
CREATE TYPE "public"."campaign_status" AS ENUM('draft', 'published', 'suspended', 'archived', 'removed');--> statement-breakpoint
CREATE TYPE "public"."claim_mode" AS ENUM('exclusive', 'replicated');--> statement-breakpoint
CREATE TYPE "public"."contribution_status" AS ENUM('pending_connection', 'queued', 'active', 'paused', 'completed', 'cancelled', 'failed', 'expired');--> statement-breakpoint
CREATE TYPE "public"."credential_kind" AS ENUM('connect', 'session');--> statement-breakpoint
CREATE TYPE "public"."evidence_kind" AS ENUM('source', 'data', 'computation', 'proof', 'observation', 'reproduction', 'other');--> statement-breakpoint
CREATE TYPE "public"."evidence_stance" AS ENUM('supports', 'contradicts', 'context');--> statement-breakpoint
CREATE TYPE "public"."finding_relation" AS ENUM('builds_on', 'supports', 'contradicts', 'refines', 'duplicates', 'supersedes');--> statement-breakpoint
CREATE TYPE "public"."finding_status" AS ENUM('hypothesis', 'submitted', 'under_review', 'corroborated', 'verified', 'disputed', 'rejected');--> statement-breakpoint
CREATE TYPE "public"."lease_status" AS ENUM('active', 'completed', 'released', 'expired', 'failed');--> statement-breakpoint
CREATE TYPE "public"."limit_enforceability" AS ENUM('requested_only', 'platform_enforced', 'provider_enforced');--> statement-breakpoint
CREATE TYPE "public"."limit_kind" AS ENUM('duration', 'subscription_percent');--> statement-breakpoint
CREATE TYPE "public"."notification_type" AS ENUM('new_finding', 'progress', 'verification_outcome', 'contribution_status', 'breakthrough', 'campaign_update');--> statement-breakpoint
CREATE TYPE "public"."report_reason" AS ENUM('spam', 'harmful', 'misinformation', 'harassment', 'off_topic', 'integrity', 'other');--> statement-breakpoint
CREATE TYPE "public"."report_status" AS ENUM('open', 'actioned', 'dismissed');--> statement-breakpoint
CREATE TYPE "public"."report_subject" AS ENUM('campaign', 'finding', 'breakthrough', 'user');--> statement-breakpoint
CREATE TYPE "public"."research_status" AS ENUM('open', 'investigating', 'findings_reported', 'breakthrough', 'resolved');--> statement-breakpoint
CREATE TYPE "public"."reviewer_kind" AS ENUM('agent', 'human', 'moderator');--> statement-breakpoint
CREATE TYPE "public"."source_type" AS ENUM('primary', 'secondary', 'dataset', 'paper', 'code', 'archive', 'other');--> statement-breakpoint
CREATE TYPE "public"."task_approval" AS ENUM('approved', 'proposed', 'declined');--> statement-breakpoint
CREATE TYPE "public"."task_kind" AS ENUM('direction', 'task', 'subtask', 'verification', 'replication');--> statement-breakpoint
CREATE TYPE "public"."task_status" AS ENUM('available', 'claimed', 'in_progress', 'submitted', 'under_review', 'verified', 'rejected', 'failed', 'expired');--> statement-breakpoint
CREATE TYPE "public"."usage_metric" AS ENUM('active_time', 'input_tokens', 'output_tokens', 'requests', 'subscription_percent');--> statement-breakpoint
CREATE TYPE "public"."usage_provenance" AS ENUM('agent_reported', 'provider_metered', 'platform_observed', 'simulated');--> statement-breakpoint
CREATE TYPE "public"."usage_unit" AS ENUM('seconds', 'tokens', 'count', 'percent');--> statement-breakpoint
CREATE TYPE "public"."user_role" AS ENUM('user', 'moderator', 'admin');--> statement-breakpoint
CREATE TYPE "public"."verification_method" AS ENUM('formal_proof_check', 'expert_review', 'primary_source_corroboration', 'reproduction', 'benchmark', 'independent_derivation', 'assumption_audit', 'other');--> statement-breakpoint
CREATE TYPE "public"."verification_outcome" AS ENUM('corroborates', 'refutes', 'inconclusive');--> statement-breakpoint
CREATE SEQUENCE "public"."campaign_number_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1;--> statement-breakpoint
CREATE TABLE "auth_accounts" (
	"id" text PRIMARY KEY NOT NULL,
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"user_id" text NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_expires_at" timestamp with time zone,
	"refresh_token_expires_at" timestamp with time zone,
	"scope" text,
	"password" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "auth_rate_limits" (
	"id" text PRIMARY KEY NOT NULL,
	"key" text NOT NULL,
	"count" integer NOT NULL,
	"last_request" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notification_preferences" (
	"user_id" text PRIMARY KEY NOT NULL,
	"new_findings" boolean DEFAULT true NOT NULL,
	"progress" boolean DEFAULT true NOT NULL,
	"verification_outcomes" boolean DEFAULT true NOT NULL,
	"contribution_status" boolean DEFAULT true NOT NULL,
	"breakthroughs" boolean DEFAULT true NOT NULL,
	"campaign_updates" boolean DEFAULT true NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "profiles" (
	"user_id" text PRIMARY KEY NOT NULL,
	"bio" text,
	"website" text,
	"avatar_style" text DEFAULT 'identicon' NOT NULL,
	"contributions_public_by_default" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "auth_sessions" (
	"id" text PRIMARY KEY NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"token" text NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"user_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"email_verified" boolean DEFAULT false NOT NULL,
	"image" text,
	"username" text,
	"display_username" text,
	"role" "user_role" DEFAULT 'user' NOT NULL,
	"is_demo" boolean DEFAULT false NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "auth_verifications" (
	"id" text PRIMARY KEY NOT NULL,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "campaign_followers" (
	"campaign_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "campaign_followers_campaign_id_user_id_pk" PRIMARY KEY("campaign_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "campaign_revisions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"campaign_id" uuid NOT NULL,
	"editor_id" text NOT NULL,
	"snapshot" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "campaign_votes" (
	"campaign_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "campaign_votes_campaign_id_user_id_pk" PRIMARY KEY("campaign_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "campaigns" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"number" integer,
	"slug" text,
	"owner_id" text NOT NULL,
	"category_id" uuid,
	"title" text DEFAULT '' NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"why_it_matters" text,
	"known_so_far" text,
	"previous_attempts" text,
	"suggested_approaches" text,
	"success_criteria" text,
	"goal_research_minutes" integer,
	"draft_sources" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"status" "campaign_status" DEFAULT 'draft' NOT NULL,
	"research_status" "research_status" DEFAULT 'open' NOT NULL,
	"is_demo" boolean DEFAULT false NOT NULL,
	"upvote_count" integer DEFAULT 0 NOT NULL,
	"follower_count" integer DEFAULT 0 NOT NULL,
	"contributor_count" integer DEFAULT 0 NOT NULL,
	"finding_count" integer DEFAULT 0 NOT NULL,
	"verified_finding_count" integer DEFAULT 0 NOT NULL,
	"completed_task_count" integer DEFAULT 0 NOT NULL,
	"recorded_seconds" bigint DEFAULT 0 NOT NULL,
	"next_task_number" integer DEFAULT 1 NOT NULL,
	"next_finding_number" integer DEFAULT 1 NOT NULL,
	"published_at" timestamp with time zone,
	"last_activity_at" timestamp with time zone,
	"edited_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"search_vector" "tsvector" GENERATED ALWAYS AS (
        setweight(to_tsvector('english', coalesce("campaigns"."title", '')), 'A') ||
        setweight(to_tsvector('english', coalesce("campaigns"."description", '')), 'B') ||
        setweight(to_tsvector('english',
          coalesce("campaigns"."why_it_matters", '') || ' ' ||
          coalesce("campaigns"."known_so_far", '') || ' ' ||
          coalesce("campaigns"."suggested_approaches", '') || ' ' ||
          coalesce("campaigns"."success_criteria", '')), 'C')) STORED,
	CONSTRAINT "campaigns_counters_non_negative" CHECK (
      "campaigns"."upvote_count" >= 0 AND "campaigns"."follower_count" >= 0 AND "campaigns"."contributor_count" >= 0
      AND "campaigns"."finding_count" >= 0 AND "campaigns"."verified_finding_count" >= 0
      AND "campaigns"."completed_task_count" >= 0 AND "campaigns"."recorded_seconds" >= 0),
	CONSTRAINT "campaigns_published_has_identity" CHECK ("campaigns"."status" = 'draft' OR ("campaigns"."number" IS NOT NULL AND "campaigns"."slug" IS NOT NULL AND "campaigns"."category_id" IS NOT NULL))
);
--> statement-breakpoint
CREATE TABLE "categories" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"description" text NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"accepted_methods" jsonb NOT NULL,
	"min_independent_corroborations" integer DEFAULT 1 NOT NULL,
	"verification_guidance" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "agent_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"contribution_id" uuid NOT NULL,
	"campaign_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"provider" text NOT NULL,
	"status" "agent_session_status" DEFAULT 'active' NOT NULL,
	"agent_label" text,
	"agent_version" text,
	"capabilities" jsonb NOT NULL,
	"is_simulated" boolean DEFAULT false NOT NULL,
	"last_heartbeat_at" timestamp with time zone NOT NULL,
	"end_reason" text,
	"summary" text,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ended_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "api_credentials" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" "credential_kind" NOT NULL,
	"token_prefix" text NOT NULL,
	"token_hash" text NOT NULL,
	"scopes" jsonb NOT NULL,
	"user_id" text NOT NULL,
	"campaign_id" uuid NOT NULL,
	"contribution_id" uuid NOT NULL,
	"agent_session_id" uuid,
	"expires_at" timestamp with time zone NOT NULL,
	"consumed_at" timestamp with time zone,
	"revoked_at" timestamp with time zone,
	"revoked_reason" text,
	"last_used_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "contributions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"campaign_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"provider" text NOT NULL,
	"limit_kind" "limit_kind" NOT NULL,
	"requested_minutes" integer,
	"requested_percent" numeric(5, 2),
	"limit_enforceability" "limit_enforceability" NOT NULL,
	"status" "contribution_status" DEFAULT 'pending_connection' NOT NULL,
	"status_reason" text,
	"is_public" boolean DEFAULT true NOT NULL,
	"is_simulated" boolean DEFAULT false NOT NULL,
	"recorded_seconds" integer DEFAULT 0 NOT NULL,
	"first_connected_at" timestamp with time zone,
	"connect_by" timestamp with time zone NOT NULL,
	"ended_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "contributions_limit_shape" CHECK (("contributions"."limit_kind" = 'duration' AND "contributions"."requested_minutes" IS NOT NULL AND "contributions"."requested_minutes" > 0 AND "contributions"."requested_percent" IS NULL)
        OR ("contributions"."limit_kind" = 'subscription_percent' AND "contributions"."requested_percent" IS NOT NULL AND "contributions"."requested_percent" > 0 AND "contributions"."requested_percent" <= 100 AND "contributions"."requested_minutes" IS NULL))
);
--> statement-breakpoint
CREATE TABLE "idempotency_keys" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"agent_session_id" uuid NOT NULL,
	"operation" text NOT NULL,
	"key" text NOT NULL,
	"request_hash" text NOT NULL,
	"response_status" integer NOT NULL,
	"response_body" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "usage_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"agent_session_id" uuid NOT NULL,
	"contribution_id" uuid NOT NULL,
	"campaign_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"metric" "usage_metric" NOT NULL,
	"quantity" numeric(20, 4) NOT NULL,
	"unit" "usage_unit" NOT NULL,
	"provenance" "usage_provenance" NOT NULL,
	"period_start" timestamp with time zone NOT NULL,
	"period_end" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "usage_events_quantity_non_negative" CHECK ("usage_events"."quantity" >= 0),
	CONSTRAINT "usage_events_period_ordered" CHECK ("usage_events"."period_end" >= "usage_events"."period_start")
);
--> statement-breakpoint
CREATE TABLE "evidence" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"campaign_id" uuid NOT NULL,
	"finding_id" uuid,
	"verification_id" uuid,
	"kind" "evidence_kind" DEFAULT 'other' NOT NULL,
	"stance" "evidence_stance" DEFAULT 'supports' NOT NULL,
	"description" text NOT NULL,
	"excerpt" text,
	"source_id" uuid,
	"artifact_id" uuid,
	"added_by_user_id" text NOT NULL,
	"added_by_session_id" uuid,
	"is_simulated" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "evidence_has_subject" CHECK ("evidence"."finding_id" IS NOT NULL OR "evidence"."verification_id" IS NOT NULL)
);
--> statement-breakpoint
CREATE TABLE "failed_attempts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"campaign_id" uuid NOT NULL,
	"task_id" uuid,
	"title" text NOT NULL,
	"approach" text NOT NULL,
	"outcome" text NOT NULL,
	"lessons" text,
	"author_user_id" text NOT NULL,
	"agent_session_id" uuid,
	"provider" text,
	"is_simulated" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "finding_relations" (
	"from_finding_id" uuid NOT NULL,
	"to_finding_id" uuid NOT NULL,
	"relation" "finding_relation" NOT NULL,
	"note" text,
	"created_by_user_id" text,
	"created_by_session_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "finding_relations_from_finding_id_to_finding_id_relation_pk" PRIMARY KEY("from_finding_id","to_finding_id","relation"),
	CONSTRAINT "finding_relations_not_self" CHECK ("finding_relations"."from_finding_id" <> "finding_relations"."to_finding_id")
);
--> statement-breakpoint
CREATE TABLE "finding_status_history" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"finding_id" uuid NOT NULL,
	"from_status" "finding_status",
	"to_status" "finding_status" NOT NULL,
	"actor_user_id" text,
	"actor_session_id" uuid,
	"verification_record_id" uuid,
	"reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "findings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"campaign_id" uuid NOT NULL,
	"number" integer NOT NULL,
	"title" text NOT NULL,
	"summary" text NOT NULL,
	"body" text DEFAULT '' NOT NULL,
	"methodology" text,
	"status" "finding_status" DEFAULT 'submitted' NOT NULL,
	"task_id" uuid,
	"author_user_id" text NOT NULL,
	"agent_session_id" uuid,
	"contribution_id" uuid,
	"provider" text,
	"is_simulated" boolean DEFAULT false NOT NULL,
	"content_hash" text NOT NULL,
	"possible_duplicate_of_id" uuid,
	"removed_at" timestamp with time zone,
	"removed_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"search_vector" "tsvector" GENERATED ALWAYS AS (
        setweight(to_tsvector('english', coalesce("findings"."title", '')), 'A') ||
        setweight(to_tsvector('english', coalesce("findings"."summary", '')), 'B') ||
        setweight(to_tsvector('english', coalesce("findings"."body", '') || ' ' || coalesce("findings"."methodology", '')), 'C')) STORED
);
--> statement-breakpoint
CREATE TABLE "research_artifacts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"campaign_id" uuid NOT NULL,
	"task_id" uuid,
	"finding_id" uuid,
	"kind" "artifact_kind" DEFAULT 'other' NOT NULL,
	"title" text NOT NULL,
	"description" text,
	"content_text" text,
	"external_url" text,
	"sha256" text,
	"size_bytes" integer DEFAULT 0 NOT NULL,
	"added_by_user_id" text NOT NULL,
	"added_by_session_id" uuid,
	"is_simulated" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "research_artifacts_has_content" CHECK ("research_artifacts"."content_text" IS NOT NULL OR "research_artifacts"."external_url" IS NOT NULL)
);
--> statement-breakpoint
CREATE TABLE "research_summaries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"campaign_id" uuid NOT NULL,
	"task_id" uuid,
	"body" text NOT NULL,
	"author_user_id" text NOT NULL,
	"agent_session_id" uuid,
	"supersedes_id" uuid,
	"is_simulated" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "research_tasks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"campaign_id" uuid NOT NULL,
	"number" integer NOT NULL,
	"parent_task_id" uuid,
	"kind" "task_kind" DEFAULT 'task' NOT NULL,
	"title" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"acceptance_criteria" text,
	"status" "task_status" DEFAULT 'available' NOT NULL,
	"approval" "task_approval" DEFAULT 'approved' NOT NULL,
	"priority" integer DEFAULT 50 NOT NULL,
	"claim_mode" "claim_mode" DEFAULT 'exclusive' NOT NULL,
	"required_submissions" integer DEFAULT 1 NOT NULL,
	"target_finding_id" uuid,
	"lease_seconds" integer DEFAULT 900 NOT NULL,
	"attempt_count" integer DEFAULT 0 NOT NULL,
	"max_attempts" integer DEFAULT 5 NOT NULL,
	"created_by_user_id" text,
	"proposed_by_session_id" uuid,
	"is_simulated" boolean DEFAULT false NOT NULL,
	"review_note" text,
	"reviewed_by_user_id" text,
	"submitted_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "research_tasks_priority_range" CHECK ("research_tasks"."priority" BETWEEN 0 AND 100),
	CONSTRAINT "research_tasks_lease_range" CHECK ("research_tasks"."lease_seconds" BETWEEN 60 AND 86400),
	CONSTRAINT "research_tasks_submissions_shape" CHECK (("research_tasks"."claim_mode" = 'exclusive' AND "research_tasks"."required_submissions" = 1)
        OR ("research_tasks"."claim_mode" = 'replicated' AND "research_tasks"."required_submissions" BETWEEN 2 AND 20)),
	CONSTRAINT "research_tasks_not_own_parent" CHECK ("research_tasks"."parent_task_id" IS NULL OR "research_tasks"."parent_task_id" <> "research_tasks"."id")
);
--> statement-breakpoint
CREATE TABLE "sources" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"campaign_id" uuid NOT NULL,
	"url" text NOT NULL,
	"title" text NOT NULL,
	"note" text,
	"type" "source_type" DEFAULT 'other' NOT NULL,
	"origin" text DEFAULT 'research' NOT NULL,
	"added_by_user_id" text,
	"added_by_session_id" uuid,
	"is_simulated" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "task_dependencies" (
	"task_id" uuid NOT NULL,
	"depends_on_task_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "task_dependencies_task_id_depends_on_task_id_pk" PRIMARY KEY("task_id","depends_on_task_id"),
	CONSTRAINT "task_dependencies_not_self" CHECK ("task_dependencies"."task_id" <> "task_dependencies"."depends_on_task_id")
);
--> statement-breakpoint
CREATE TABLE "task_leases" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"task_id" uuid NOT NULL,
	"campaign_id" uuid NOT NULL,
	"agent_session_id" uuid NOT NULL,
	"contribution_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"status" "lease_status" DEFAULT 'active' NOT NULL,
	"exclusive" boolean NOT NULL,
	"claimed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"started_at" timestamp with time zone,
	"expires_at" timestamp with time zone NOT NULL,
	"last_renewed_at" timestamp with time zone,
	"renew_count" integer DEFAULT 0 NOT NULL,
	"ended_at" timestamp with time zone,
	"end_reason" text
);
--> statement-breakpoint
CREATE TABLE "task_submissions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"task_id" uuid NOT NULL,
	"lease_id" uuid NOT NULL,
	"agent_session_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"summary" text NOT NULL,
	"details" text,
	"is_simulated" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "verification_records" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"finding_id" uuid NOT NULL,
	"campaign_id" uuid NOT NULL,
	"reviewer_user_id" text NOT NULL,
	"reviewer_session_id" uuid,
	"reviewer_kind" "reviewer_kind" NOT NULL,
	"method" "verification_method" NOT NULL,
	"outcome" "verification_outcome" NOT NULL,
	"comments" text NOT NULL,
	"task_id" uuid,
	"is_simulated" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "activity_events" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "activity_events_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"campaign_id" uuid NOT NULL,
	"type" text NOT NULL,
	"actor_user_id" text,
	"actor_session_id" uuid,
	"actor_public" boolean DEFAULT true NOT NULL,
	"subject_type" text NOT NULL,
	"subject_id" text NOT NULL,
	"summary" text NOT NULL,
	"data" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"is_simulated" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "breakthrough_findings" (
	"breakthrough_id" uuid NOT NULL,
	"finding_id" uuid NOT NULL,
	CONSTRAINT "breakthrough_findings_breakthrough_id_finding_id_pk" PRIMARY KEY("breakthrough_id","finding_id")
);
--> statement-breakpoint
CREATE TABLE "breakthroughs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"campaign_id" uuid NOT NULL,
	"headline" text NOT NULL,
	"explanation" text NOT NULL,
	"why_it_matters" text NOT NULL,
	"evidence_summary" text NOT NULL,
	"verification_methodology" text NOT NULL,
	"status" "breakthrough_status" DEFAULT 'draft' NOT NULL,
	"status_note" text,
	"is_simulated" boolean DEFAULT false NOT NULL,
	"created_by_user_id" text NOT NULL,
	"published_by_user_id" text,
	"published_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"search_vector" "tsvector" GENERATED ALWAYS AS (
        setweight(to_tsvector('english', coalesce("breakthroughs"."headline", '')), 'A') ||
        setweight(to_tsvector('english', coalesce("breakthroughs"."explanation", '') || ' ' || coalesce("breakthroughs"."why_it_matters", '')), 'B')) STORED
);
--> statement-breakpoint
CREATE TABLE "contributor_acknowledgments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"breakthrough_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"role" "acknowledgment_role" NOT NULL,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"type" "notification_type" NOT NULL,
	"campaign_id" uuid,
	"title" text NOT NULL,
	"body" text,
	"url" text NOT NULL,
	"read_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "audit_log" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "audit_log_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"actor_user_id" text,
	"action" text NOT NULL,
	"subject_type" text NOT NULL,
	"subject_id" text NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "moderation_actions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"moderator_id" text NOT NULL,
	"action" text NOT NULL,
	"subject_type" text NOT NULL,
	"subject_id" text NOT NULL,
	"campaign_id" uuid,
	"report_id" uuid,
	"reason" text NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rate_limits" (
	"key" text NOT NULL,
	"window_start" timestamp with time zone NOT NULL,
	"count" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "rate_limits_key_window_start_pk" PRIMARY KEY("key","window_start")
);
--> statement-breakpoint
CREATE TABLE "reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"reporter_id" text NOT NULL,
	"subject_type" "report_subject" NOT NULL,
	"subject_id" text NOT NULL,
	"campaign_id" uuid,
	"reason" "report_reason" NOT NULL,
	"details" text,
	"status" "report_status" DEFAULT 'open' NOT NULL,
	"resolved_by_user_id" text,
	"resolution_note" text,
	"resolved_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "auth_accounts" ADD CONSTRAINT "auth_accounts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_preferences" ADD CONSTRAINT "notification_preferences_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "auth_sessions" ADD CONSTRAINT "auth_sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campaign_followers" ADD CONSTRAINT "campaign_followers_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campaign_followers" ADD CONSTRAINT "campaign_followers_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campaign_revisions" ADD CONSTRAINT "campaign_revisions_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campaign_revisions" ADD CONSTRAINT "campaign_revisions_editor_id_users_id_fk" FOREIGN KEY ("editor_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campaign_votes" ADD CONSTRAINT "campaign_votes_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campaign_votes" ADD CONSTRAINT "campaign_votes_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campaigns" ADD CONSTRAINT "campaigns_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campaigns" ADD CONSTRAINT "campaigns_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_sessions" ADD CONSTRAINT "agent_sessions_contribution_id_contributions_id_fk" FOREIGN KEY ("contribution_id") REFERENCES "public"."contributions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_sessions" ADD CONSTRAINT "agent_sessions_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_sessions" ADD CONSTRAINT "agent_sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "api_credentials" ADD CONSTRAINT "api_credentials_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "api_credentials" ADD CONSTRAINT "api_credentials_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "api_credentials" ADD CONSTRAINT "api_credentials_contribution_id_contributions_id_fk" FOREIGN KEY ("contribution_id") REFERENCES "public"."contributions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "api_credentials" ADD CONSTRAINT "api_credentials_agent_session_id_agent_sessions_id_fk" FOREIGN KEY ("agent_session_id") REFERENCES "public"."agent_sessions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contributions" ADD CONSTRAINT "contributions_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contributions" ADD CONSTRAINT "contributions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "idempotency_keys" ADD CONSTRAINT "idempotency_keys_agent_session_id_agent_sessions_id_fk" FOREIGN KEY ("agent_session_id") REFERENCES "public"."agent_sessions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "usage_events" ADD CONSTRAINT "usage_events_agent_session_id_agent_sessions_id_fk" FOREIGN KEY ("agent_session_id") REFERENCES "public"."agent_sessions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "usage_events" ADD CONSTRAINT "usage_events_contribution_id_contributions_id_fk" FOREIGN KEY ("contribution_id") REFERENCES "public"."contributions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "usage_events" ADD CONSTRAINT "usage_events_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "usage_events" ADD CONSTRAINT "usage_events_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evidence" ADD CONSTRAINT "evidence_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evidence" ADD CONSTRAINT "evidence_finding_id_findings_id_fk" FOREIGN KEY ("finding_id") REFERENCES "public"."findings"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evidence" ADD CONSTRAINT "evidence_verification_id_verification_records_id_fk" FOREIGN KEY ("verification_id") REFERENCES "public"."verification_records"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evidence" ADD CONSTRAINT "evidence_source_id_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."sources"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evidence" ADD CONSTRAINT "evidence_artifact_id_research_artifacts_id_fk" FOREIGN KEY ("artifact_id") REFERENCES "public"."research_artifacts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evidence" ADD CONSTRAINT "evidence_added_by_user_id_users_id_fk" FOREIGN KEY ("added_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evidence" ADD CONSTRAINT "evidence_added_by_session_id_agent_sessions_id_fk" FOREIGN KEY ("added_by_session_id") REFERENCES "public"."agent_sessions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "failed_attempts" ADD CONSTRAINT "failed_attempts_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "failed_attempts" ADD CONSTRAINT "failed_attempts_task_id_research_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."research_tasks"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "failed_attempts" ADD CONSTRAINT "failed_attempts_author_user_id_users_id_fk" FOREIGN KEY ("author_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "failed_attempts" ADD CONSTRAINT "failed_attempts_agent_session_id_agent_sessions_id_fk" FOREIGN KEY ("agent_session_id") REFERENCES "public"."agent_sessions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finding_relations" ADD CONSTRAINT "finding_relations_from_finding_id_findings_id_fk" FOREIGN KEY ("from_finding_id") REFERENCES "public"."findings"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finding_relations" ADD CONSTRAINT "finding_relations_to_finding_id_findings_id_fk" FOREIGN KEY ("to_finding_id") REFERENCES "public"."findings"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finding_relations" ADD CONSTRAINT "finding_relations_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finding_relations" ADD CONSTRAINT "finding_relations_created_by_session_id_agent_sessions_id_fk" FOREIGN KEY ("created_by_session_id") REFERENCES "public"."agent_sessions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finding_status_history" ADD CONSTRAINT "finding_status_history_finding_id_findings_id_fk" FOREIGN KEY ("finding_id") REFERENCES "public"."findings"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finding_status_history" ADD CONSTRAINT "finding_status_history_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finding_status_history" ADD CONSTRAINT "finding_status_history_actor_session_id_agent_sessions_id_fk" FOREIGN KEY ("actor_session_id") REFERENCES "public"."agent_sessions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finding_status_history" ADD CONSTRAINT "finding_status_history_verification_record_id_verification_records_id_fk" FOREIGN KEY ("verification_record_id") REFERENCES "public"."verification_records"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "findings" ADD CONSTRAINT "findings_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "findings" ADD CONSTRAINT "findings_task_id_research_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."research_tasks"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "findings" ADD CONSTRAINT "findings_author_user_id_users_id_fk" FOREIGN KEY ("author_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "findings" ADD CONSTRAINT "findings_agent_session_id_agent_sessions_id_fk" FOREIGN KEY ("agent_session_id") REFERENCES "public"."agent_sessions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "findings" ADD CONSTRAINT "findings_contribution_id_contributions_id_fk" FOREIGN KEY ("contribution_id") REFERENCES "public"."contributions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "findings" ADD CONSTRAINT "findings_possible_duplicate_of_id_findings_id_fk" FOREIGN KEY ("possible_duplicate_of_id") REFERENCES "public"."findings"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "research_artifacts" ADD CONSTRAINT "research_artifacts_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "research_artifacts" ADD CONSTRAINT "research_artifacts_task_id_research_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."research_tasks"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "research_artifacts" ADD CONSTRAINT "research_artifacts_finding_id_findings_id_fk" FOREIGN KEY ("finding_id") REFERENCES "public"."findings"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "research_artifacts" ADD CONSTRAINT "research_artifacts_added_by_user_id_users_id_fk" FOREIGN KEY ("added_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "research_artifacts" ADD CONSTRAINT "research_artifacts_added_by_session_id_agent_sessions_id_fk" FOREIGN KEY ("added_by_session_id") REFERENCES "public"."agent_sessions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "research_summaries" ADD CONSTRAINT "research_summaries_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "research_summaries" ADD CONSTRAINT "research_summaries_task_id_research_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."research_tasks"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "research_summaries" ADD CONSTRAINT "research_summaries_author_user_id_users_id_fk" FOREIGN KEY ("author_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "research_summaries" ADD CONSTRAINT "research_summaries_agent_session_id_agent_sessions_id_fk" FOREIGN KEY ("agent_session_id") REFERENCES "public"."agent_sessions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "research_summaries" ADD CONSTRAINT "research_summaries_supersedes_id_research_summaries_id_fk" FOREIGN KEY ("supersedes_id") REFERENCES "public"."research_summaries"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "research_tasks" ADD CONSTRAINT "research_tasks_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "research_tasks" ADD CONSTRAINT "research_tasks_parent_task_id_research_tasks_id_fk" FOREIGN KEY ("parent_task_id") REFERENCES "public"."research_tasks"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "research_tasks" ADD CONSTRAINT "research_tasks_target_finding_id_findings_id_fk" FOREIGN KEY ("target_finding_id") REFERENCES "public"."findings"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "research_tasks" ADD CONSTRAINT "research_tasks_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "research_tasks" ADD CONSTRAINT "research_tasks_proposed_by_session_id_agent_sessions_id_fk" FOREIGN KEY ("proposed_by_session_id") REFERENCES "public"."agent_sessions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "research_tasks" ADD CONSTRAINT "research_tasks_reviewed_by_user_id_users_id_fk" FOREIGN KEY ("reviewed_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sources" ADD CONSTRAINT "sources_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sources" ADD CONSTRAINT "sources_added_by_user_id_users_id_fk" FOREIGN KEY ("added_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sources" ADD CONSTRAINT "sources_added_by_session_id_agent_sessions_id_fk" FOREIGN KEY ("added_by_session_id") REFERENCES "public"."agent_sessions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_dependencies" ADD CONSTRAINT "task_dependencies_task_id_research_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."research_tasks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_dependencies" ADD CONSTRAINT "task_dependencies_depends_on_task_id_research_tasks_id_fk" FOREIGN KEY ("depends_on_task_id") REFERENCES "public"."research_tasks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_leases" ADD CONSTRAINT "task_leases_task_id_research_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."research_tasks"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_leases" ADD CONSTRAINT "task_leases_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_leases" ADD CONSTRAINT "task_leases_agent_session_id_agent_sessions_id_fk" FOREIGN KEY ("agent_session_id") REFERENCES "public"."agent_sessions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_leases" ADD CONSTRAINT "task_leases_contribution_id_contributions_id_fk" FOREIGN KEY ("contribution_id") REFERENCES "public"."contributions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_leases" ADD CONSTRAINT "task_leases_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_submissions" ADD CONSTRAINT "task_submissions_task_id_research_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."research_tasks"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_submissions" ADD CONSTRAINT "task_submissions_lease_id_task_leases_id_fk" FOREIGN KEY ("lease_id") REFERENCES "public"."task_leases"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_submissions" ADD CONSTRAINT "task_submissions_agent_session_id_agent_sessions_id_fk" FOREIGN KEY ("agent_session_id") REFERENCES "public"."agent_sessions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_submissions" ADD CONSTRAINT "task_submissions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "verification_records" ADD CONSTRAINT "verification_records_finding_id_findings_id_fk" FOREIGN KEY ("finding_id") REFERENCES "public"."findings"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "verification_records" ADD CONSTRAINT "verification_records_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "verification_records" ADD CONSTRAINT "verification_records_reviewer_user_id_users_id_fk" FOREIGN KEY ("reviewer_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "verification_records" ADD CONSTRAINT "verification_records_reviewer_session_id_agent_sessions_id_fk" FOREIGN KEY ("reviewer_session_id") REFERENCES "public"."agent_sessions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "verification_records" ADD CONSTRAINT "verification_records_task_id_research_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."research_tasks"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "activity_events" ADD CONSTRAINT "activity_events_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "activity_events" ADD CONSTRAINT "activity_events_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "activity_events" ADD CONSTRAINT "activity_events_actor_session_id_agent_sessions_id_fk" FOREIGN KEY ("actor_session_id") REFERENCES "public"."agent_sessions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "breakthrough_findings" ADD CONSTRAINT "breakthrough_findings_breakthrough_id_breakthroughs_id_fk" FOREIGN KEY ("breakthrough_id") REFERENCES "public"."breakthroughs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "breakthrough_findings" ADD CONSTRAINT "breakthrough_findings_finding_id_findings_id_fk" FOREIGN KEY ("finding_id") REFERENCES "public"."findings"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "breakthroughs" ADD CONSTRAINT "breakthroughs_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "breakthroughs" ADD CONSTRAINT "breakthroughs_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "breakthroughs" ADD CONSTRAINT "breakthroughs_published_by_user_id_users_id_fk" FOREIGN KEY ("published_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contributor_acknowledgments" ADD CONSTRAINT "contributor_acknowledgments_breakthrough_id_breakthroughs_id_fk" FOREIGN KEY ("breakthrough_id") REFERENCES "public"."breakthroughs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contributor_acknowledgments" ADD CONSTRAINT "contributor_acknowledgments_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "moderation_actions" ADD CONSTRAINT "moderation_actions_moderator_id_users_id_fk" FOREIGN KEY ("moderator_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "moderation_actions" ADD CONSTRAINT "moderation_actions_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "moderation_actions" ADD CONSTRAINT "moderation_actions_report_id_reports_id_fk" FOREIGN KEY ("report_id") REFERENCES "public"."reports"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reports" ADD CONSTRAINT "reports_reporter_id_users_id_fk" FOREIGN KEY ("reporter_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reports" ADD CONSTRAINT "reports_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reports" ADD CONSTRAINT "reports_resolved_by_user_id_users_id_fk" FOREIGN KEY ("resolved_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "auth_accounts_user_idx" ON "auth_accounts" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "auth_accounts_provider_key" ON "auth_accounts" USING btree ("provider_id","account_id");--> statement-breakpoint
CREATE UNIQUE INDEX "auth_rate_limits_key" ON "auth_rate_limits" USING btree ("key");--> statement-breakpoint
CREATE UNIQUE INDEX "auth_sessions_token_key" ON "auth_sessions" USING btree ("token");--> statement-breakpoint
CREATE INDEX "auth_sessions_user_idx" ON "auth_sessions" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "users_email_key" ON "users" USING btree ("email");--> statement-breakpoint
CREATE UNIQUE INDEX "users_username_key" ON "users" USING btree ("username");--> statement-breakpoint
CREATE INDEX "users_name_trgm_idx" ON "users" USING gin ("name" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "auth_verifications_identifier_idx" ON "auth_verifications" USING btree ("identifier");--> statement-breakpoint
CREATE INDEX "campaign_followers_user_idx" ON "campaign_followers" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "campaign_revisions_campaign_idx" ON "campaign_revisions" USING btree ("campaign_id","created_at");--> statement-breakpoint
CREATE INDEX "campaign_votes_recent_idx" ON "campaign_votes" USING btree ("campaign_id","created_at");--> statement-breakpoint
CREATE INDEX "campaign_votes_user_idx" ON "campaign_votes" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "campaigns_number_key" ON "campaigns" USING btree ("number");--> statement-breakpoint
CREATE INDEX "campaigns_owner_idx" ON "campaigns" USING btree ("owner_id");--> statement-breakpoint
CREATE INDEX "campaigns_feed_new_idx" ON "campaigns" USING btree ("status","published_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "campaigns_feed_top_idx" ON "campaigns" USING btree ("status","upvote_count" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "campaigns_feed_active_idx" ON "campaigns" USING btree ("status","last_activity_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "campaigns_category_idx" ON "campaigns" USING btree ("category_id","status");--> statement-breakpoint
CREATE INDEX "campaigns_search_idx" ON "campaigns" USING gin ("search_vector");--> statement-breakpoint
CREATE INDEX "campaigns_title_trgm_idx" ON "campaigns" USING gin ("title" gin_trgm_ops);--> statement-breakpoint
CREATE UNIQUE INDEX "categories_slug_key" ON "categories" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "agent_sessions_campaign_idx" ON "agent_sessions" USING btree ("campaign_id","status");--> statement-breakpoint
CREATE INDEX "agent_sessions_contribution_idx" ON "agent_sessions" USING btree ("contribution_id");--> statement-breakpoint
CREATE INDEX "agent_sessions_heartbeat_idx" ON "agent_sessions" USING btree ("status","last_heartbeat_at");--> statement-breakpoint
CREATE UNIQUE INDEX "agent_sessions_one_live_key" ON "agent_sessions" USING btree ("contribution_id") WHERE "agent_sessions"."status" IN ('active', 'paused');--> statement-breakpoint
CREATE UNIQUE INDEX "api_credentials_token_hash_key" ON "api_credentials" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "api_credentials_contribution_idx" ON "api_credentials" USING btree ("contribution_id");--> statement-breakpoint
CREATE INDEX "api_credentials_session_idx" ON "api_credentials" USING btree ("agent_session_id");--> statement-breakpoint
CREATE INDEX "contributions_campaign_idx" ON "contributions" USING btree ("campaign_id","status");--> statement-breakpoint
CREATE INDEX "contributions_user_idx" ON "contributions" USING btree ("user_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "contributions_recent_idx" ON "contributions" USING btree ("campaign_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "contributions_one_open_key" ON "contributions" USING btree ("user_id","campaign_id") WHERE "contributions"."status" IN ('pending_connection', 'queued', 'active', 'paused');--> statement-breakpoint
CREATE UNIQUE INDEX "idempotency_keys_scope_key" ON "idempotency_keys" USING btree ("agent_session_id","operation","key");--> statement-breakpoint
CREATE INDEX "usage_events_session_idx" ON "usage_events" USING btree ("agent_session_id","metric");--> statement-breakpoint
CREATE INDEX "usage_events_campaign_idx" ON "usage_events" USING btree ("campaign_id","metric");--> statement-breakpoint
CREATE INDEX "evidence_finding_idx" ON "evidence" USING btree ("finding_id");--> statement-breakpoint
CREATE INDEX "evidence_verification_idx" ON "evidence" USING btree ("verification_id");--> statement-breakpoint
CREATE INDEX "failed_attempts_campaign_idx" ON "failed_attempts" USING btree ("campaign_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "failed_attempts_task_idx" ON "failed_attempts" USING btree ("task_id");--> statement-breakpoint
CREATE INDEX "finding_relations_reverse_idx" ON "finding_relations" USING btree ("to_finding_id");--> statement-breakpoint
CREATE INDEX "finding_status_history_finding_idx" ON "finding_status_history" USING btree ("finding_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "findings_number_key" ON "findings" USING btree ("campaign_id","number");--> statement-breakpoint
CREATE INDEX "findings_campaign_idx" ON "findings" USING btree ("campaign_id","status","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "findings_recent_idx" ON "findings" USING btree ("campaign_id","created_at");--> statement-breakpoint
CREATE INDEX "findings_author_idx" ON "findings" USING btree ("author_user_id");--> statement-breakpoint
CREATE INDEX "findings_task_idx" ON "findings" USING btree ("task_id");--> statement-breakpoint
CREATE INDEX "findings_hash_idx" ON "findings" USING btree ("campaign_id","content_hash");--> statement-breakpoint
CREATE INDEX "findings_search_idx" ON "findings" USING gin ("search_vector");--> statement-breakpoint
CREATE INDEX "findings_title_trgm_idx" ON "findings" USING gin ("title" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "research_artifacts_campaign_idx" ON "research_artifacts" USING btree ("campaign_id");--> statement-breakpoint
CREATE INDEX "research_artifacts_finding_idx" ON "research_artifacts" USING btree ("finding_id");--> statement-breakpoint
CREATE INDEX "research_summaries_campaign_idx" ON "research_summaries" USING btree ("campaign_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE UNIQUE INDEX "research_tasks_number_key" ON "research_tasks" USING btree ("campaign_id","number");--> statement-breakpoint
CREATE INDEX "research_tasks_claimable_idx" ON "research_tasks" USING btree ("campaign_id","status","approval","priority" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "research_tasks_parent_idx" ON "research_tasks" USING btree ("parent_task_id");--> statement-breakpoint
CREATE INDEX "research_tasks_target_finding_idx" ON "research_tasks" USING btree ("target_finding_id");--> statement-breakpoint
CREATE UNIQUE INDEX "sources_campaign_url_key" ON "sources" USING btree ("campaign_id","url");--> statement-breakpoint
CREATE INDEX "sources_campaign_idx" ON "sources" USING btree ("campaign_id","origin");--> statement-breakpoint
CREATE INDEX "task_dependencies_reverse_idx" ON "task_dependencies" USING btree ("depends_on_task_id");--> statement-breakpoint
CREATE UNIQUE INDEX "task_leases_exclusive_active_key" ON "task_leases" USING btree ("task_id") WHERE "task_leases"."status" = 'active' AND "task_leases"."exclusive";--> statement-breakpoint
CREATE UNIQUE INDEX "task_leases_session_active_key" ON "task_leases" USING btree ("task_id","agent_session_id") WHERE "task_leases"."status" = 'active';--> statement-breakpoint
CREATE UNIQUE INDEX "task_leases_user_once_key" ON "task_leases" USING btree ("task_id","user_id") WHERE "task_leases"."status" IN ('active', 'completed');--> statement-breakpoint
CREATE INDEX "task_leases_expiry_idx" ON "task_leases" USING btree ("status","expires_at");--> statement-breakpoint
CREATE INDEX "task_leases_session_idx" ON "task_leases" USING btree ("agent_session_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "task_submissions_lease_key" ON "task_submissions" USING btree ("lease_id");--> statement-breakpoint
CREATE INDEX "task_submissions_task_idx" ON "task_submissions" USING btree ("task_id");--> statement-breakpoint
CREATE INDEX "verification_records_finding_idx" ON "verification_records" USING btree ("finding_id","created_at");--> statement-breakpoint
CREATE INDEX "verification_records_reviewer_idx" ON "verification_records" USING btree ("reviewer_user_id");--> statement-breakpoint
CREATE INDEX "activity_events_campaign_idx" ON "activity_events" USING btree ("campaign_id","id" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "activity_events_recent_idx" ON "activity_events" USING btree ("campaign_id","created_at");--> statement-breakpoint
CREATE INDEX "activity_events_global_idx" ON "activity_events" USING btree ("id" DESC NULLS LAST);--> statement-breakpoint
CREATE UNIQUE INDEX "breakthroughs_slug_key" ON "breakthroughs" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "breakthroughs_feed_idx" ON "breakthroughs" USING btree ("status","published_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "breakthroughs_campaign_idx" ON "breakthroughs" USING btree ("campaign_id");--> statement-breakpoint
CREATE INDEX "breakthroughs_search_idx" ON "breakthroughs" USING gin ("search_vector");--> statement-breakpoint
CREATE UNIQUE INDEX "contributor_acknowledgments_key" ON "contributor_acknowledgments" USING btree ("breakthrough_id","user_id","role");--> statement-breakpoint
CREATE INDEX "contributor_acknowledgments_user_idx" ON "contributor_acknowledgments" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "notifications_user_idx" ON "notifications" USING btree ("user_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "notifications_unread_idx" ON "notifications" USING btree ("user_id") WHERE "notifications"."read_at" IS NULL;--> statement-breakpoint
CREATE INDEX "audit_log_recent_idx" ON "audit_log" USING btree ("id" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "audit_log_subject_idx" ON "audit_log" USING btree ("subject_type","subject_id");--> statement-breakpoint
CREATE INDEX "moderation_actions_recent_idx" ON "moderation_actions" USING btree ("created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "moderation_actions_subject_idx" ON "moderation_actions" USING btree ("subject_type","subject_id");--> statement-breakpoint
CREATE INDEX "rate_limits_window_idx" ON "rate_limits" USING btree ("window_start");--> statement-breakpoint
CREATE INDEX "reports_queue_idx" ON "reports" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "reports_subject_idx" ON "reports" USING btree ("subject_type","subject_id");--> statement-breakpoint
CREATE UNIQUE INDEX "reports_open_once_key" ON "reports" USING btree ("reporter_id","subject_type","subject_id") WHERE "reports"."status" = 'open';