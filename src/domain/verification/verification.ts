import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { type MaybeActor, requireModerator } from "@/auth/policies";
import { type Db, getDb } from "@/db/client";
import {
  campaigns,
  categories,
  findings,
  findingStatusHistory,
  moderationActions,
  verificationRecords,
  VERIFICATION_METHODS,
  VERIFICATION_OUTCOMES,
  type FindingStatus,
  type ReviewerKind,
  type VerificationMethod,
} from "@/db/schema";
import { now } from "@/lib/clock";
import { DomainError, notFound, validationFailed } from "@/lib/errors";
import { findingId as formatFindingId } from "@/lib/format";
import { tidyMultiline } from "@/lib/text";
import { recordEvent } from "../activity/events";
import { fieldErrorsFrom } from "../campaigns/schemas";
import { assertFindingTransition, FINDING_STATUS_LABELS } from "../memory/finding-state";
import { attachEvidence, evidenceInputSchema, requireFinding } from "../memory/findings";
import { notifyCampaignAudience, notifyUsers } from "../notifications/notifications";
import {
  automaticStatusAfterReview,
  type ReviewTally,
  tallyReviews,
  VERIFICATION_OUTCOME_LABELS,
  verificationReadiness,
  type VerificationReadiness,
  type VerificationStandard,
} from "./policy";

type FindingRow = typeof findings.$inferSelect;

export const verificationInputSchema = z.object({
  method: z.enum(VERIFICATION_METHODS),
  outcome: z.enum(VERIFICATION_OUTCOMES),
  comments: z
    .string()
    .trim()
    .min(20, "Explain what was checked and what was found.")
    .max(6000),
  evidence: z.array(evidenceInputSchema).max(20).default([]),
  /** The verification or replication task this review fulfils, if any. */
  taskNumber: z.number().int().positive().optional(),
});
export type VerificationInput = z.input<typeof verificationInputSchema>;

export type Reviewer = {
  userId: string;
  sessionId: string | null;
  kind: ReviewerKind;
  /** Whether the reviewer's name may be shown in public activity. */
  isPublic: boolean;
  isSimulated: boolean;
};

async function loadStandard(db: Db, campaignId: string): Promise<VerificationStandard> {
  const [row] = await db
    .select({
      acceptedMethods: categories.acceptedMethods,
      minIndependentCorroborations: categories.minIndependentCorroborations,
    })
    .from(campaigns)
    .innerJoin(categories, eq(categories.id, campaigns.categoryId))
    .where(eq(campaigns.id, campaignId));
  return row ?? { acceptedMethods: [], minIndependentCorroborations: 1 };
}

async function loadTally(
  db: Db,
  finding: Pick<FindingRow, "id" | "authorUserId">,
  standard: VerificationStandard,
): Promise<ReviewTally> {
  const records = await db
    .select({
      reviewerUserId: verificationRecords.reviewerUserId,
      outcome: verificationRecords.outcome,
      method: verificationRecords.method,
    })
    .from(verificationRecords)
    .where(eq(verificationRecords.findingId, finding.id));
  return tallyReviews(records, finding.authorUserId, standard);
}

type StatusChange = {
  to: FindingStatus;
  actorUserId: string | null;
  actorSessionId?: string | null;
  actorPublic?: boolean;
  reason: string | null;
  verificationRecordId?: string | null;
  isSimulated?: boolean;
};

/**
 * The only place a finding's status changes after submission. Enforces the
 * state machine, appends to the audit history, keeps the campaign's verified
 * count in step, and tells the people who should know.
 */
async function changeFindingStatus(db: Db, finding: FindingRow, change: StatusChange): Promise<void> {
  if (finding.status === change.to) return;
  assertFindingTransition(finding.status, change.to);
  const at = now();

  await db.update(findings).set({ status: change.to }).where(eq(findings.id, finding.id));
  await db.insert(findingStatusHistory).values({
    findingId: finding.id,
    fromStatus: finding.status,
    toStatus: change.to,
    actorUserId: change.actorUserId,
    actorSessionId: change.actorSessionId ?? null,
    verificationRecordId: change.verificationRecordId ?? null,
    reason: change.reason,
    createdAt: at,
  });

  const delta = (change.to === "verified" ? 1 : 0) - (finding.status === "verified" ? 1 : 0);
  if (delta !== 0) {
    await db
      .update(campaigns)
      .set({ verifiedFindingCount: sql`greatest(0, ${campaigns.verifiedFindingCount} + ${delta})` })
      .where(eq(campaigns.id, finding.campaignId));
  }

  const [campaign] = await db
    .select({ number: campaigns.number, slug: campaigns.slug })
    .from(campaigns)
    .where(eq(campaigns.id, finding.campaignId));
  const label = formatFindingId(finding.number);
  const url = `/q/${campaign?.number}/${campaign?.slug}/findings/${finding.number}`;
  const summaries: Partial<Record<FindingStatus, string>> = {
    corroborated: `${label} was independently corroborated: ${finding.title}`,
    verified: `${label} was verified by a moderator: ${finding.title}`,
    disputed:
      finding.status === "verified"
        ? `verification of ${label} was revoked and the finding is now disputed`
        : `${label} is now disputed: contradicting evidence was raised`,
    rejected: `${label} was rejected after review`,
    under_review: `${label} is under review`,
    submitted: `${label} was returned to submitted`,
  };

  await recordEvent(db, {
    campaignId: finding.campaignId,
    type: "finding_status_changed",
    summary: summaries[change.to] ?? `${label} is now ${FINDING_STATUS_LABELS[change.to].toLowerCase()}`,
    subjectType: "finding",
    subjectId: finding.id,
    actorUserId: change.actorUserId,
    actorSessionId: change.actorSessionId ?? null,
    actorPublic: change.actorPublic ?? true,
    data: { findingNumber: finding.number, from: finding.status, to: change.to },
    isSimulated: change.isSimulated ?? finding.isSimulated,
  });

  await notifyUsers(
    db,
    [finding.authorUserId],
    {
      type: "verification_outcome",
      title: `Your finding ${label} is now ${FINDING_STATUS_LABELS[change.to].toLowerCase()}`,
      body: change.reason ?? finding.title,
      url,
      campaignId: finding.campaignId,
    },
    { excludeUserId: change.actorUserId },
  );
  if (change.to === "corroborated" || change.to === "verified") {
    await notifyCampaignAudience(
      db,
      finding.campaignId,
      {
        type: "progress",
        title:
          change.to === "verified"
            ? "A finding was verified"
            : "A finding was independently corroborated",
        body: `${label}: ${finding.title}`,
        url,
      },
      { excludeUserId: finding.authorUserId },
    );
  }
}

export type SubmitVerificationResult = {
  verificationId: string;
  findingNumber: number;
  findingStatus: FindingStatus;
  tally: ReviewTally;
};

/**
 * Record an independent review of a finding. The record is stored separately
 * from the finding and is never edited afterwards.
 */
export async function submitVerification(
  reviewer: Reviewer,
  campaignId: string,
  findingNumber: number,
  input: unknown,
  db: Db = getDb(),
): Promise<SubmitVerificationResult> {
  const parsed = verificationInputSchema.safeParse(input);
  if (!parsed.success) {
    throw validationFailed("The verification is invalid.", fieldErrorsFrom(parsed.error));
  }
  const data = parsed.data;

  return db.transaction(async (tx) => {
    const [finding] = await tx
      .select()
      .from(findings)
      .where(and(eq(findings.campaignId, campaignId), eq(findings.number, findingNumber)))
      .for("update");
    if (!finding || finding.removedAt) throw notFound("Finding");
    if (finding.authorUserId === reviewer.userId) {
      throw new DomainError(
        "self_verification_forbidden",
        "You cannot verify your own finding. Independent verification must come from someone else.",
        403,
      );
    }

    let taskId: string | null = null;
    if (data.taskNumber) {
      const result = await tx.execute<{ id: string }>(sql`
        select id from research_tasks
        where campaign_id = ${campaignId} and number = ${data.taskNumber}`);
      taskId = result.rows[0]?.id ?? null;
      if (!taskId) throw notFound("Task");
    }

    const at = now();
    const [record] = await tx
      .insert(verificationRecords)
      .values({
        findingId: finding.id,
        campaignId,
        reviewerUserId: reviewer.userId,
        reviewerSessionId: reviewer.sessionId,
        reviewerKind: reviewer.kind,
        method: data.method,
        outcome: data.outcome,
        comments: tidyMultiline(data.comments),
        taskId,
        isSimulated: reviewer.isSimulated,
        createdAt: at,
      })
      .returning({ id: verificationRecords.id });
    await attachEvidence(
      tx,
      { campaignId, userId: reviewer.userId, sessionId: reviewer.sessionId, isSimulated: reviewer.isSimulated },
      { verificationId: record!.id },
      data.evidence,
    );

    await recordEvent(tx, {
      campaignId,
      type: "verification_completed",
      summary: `completed an independent review of ${formatFindingId(finding.number)}: ${VERIFICATION_OUTCOME_LABELS[data.outcome].toLowerCase()}`,
      subjectType: "verification",
      subjectId: record!.id,
      actorUserId: reviewer.userId,
      actorSessionId: reviewer.sessionId,
      actorPublic: reviewer.isPublic,
      data: { findingNumber: finding.number, outcome: data.outcome, method: data.method },
      isSimulated: reviewer.isSimulated,
    });

    const standard = await loadStandard(tx, campaignId);
    const tally = await loadTally(tx, finding, standard);
    const next = automaticStatusAfterReview(finding.status, data.outcome, tally, standard);
    if (next) {
      await changeFindingStatus(tx, finding, {
        to: next,
        actorUserId: reviewer.userId,
        actorSessionId: reviewer.sessionId,
        actorPublic: reviewer.isPublic,
        reason:
          next === "corroborated"
            ? "Independent review reached a consistent result"
            : "Independent review raised contradicting evidence",
        verificationRecordId: record!.id,
        isSimulated: reviewer.isSimulated,
      });
    } else {
      // No automatic change; still tell the author their work was reviewed.
      const [campaign] = await tx
        .select({ number: campaigns.number, slug: campaigns.slug })
        .from(campaigns)
        .where(eq(campaigns.id, campaignId));
      await notifyUsers(
        tx,
        [finding.authorUserId],
        {
          type: "verification_outcome",
          title: `${formatFindingId(finding.number)} received an independent review`,
          body: `${VERIFICATION_OUTCOME_LABELS[data.outcome]}: ${finding.title}`,
          url: `/q/${campaign?.number}/${campaign?.slug}/findings/${finding.number}`,
          campaignId,
        },
        { excludeUserId: reviewer.userId },
      );
    }

    return {
      verificationId: record!.id,
      findingNumber: finding.number,
      findingStatus: next ?? finding.status,
      tally,
    };
  });
}

// ---------------------------------------------------------------------------
// Moderator review process
// ---------------------------------------------------------------------------

export const MODERATOR_DECISIONS = [
  "start_review",
  "verify",
  "reject",
  "dispute",
  "reopen",
] as const;
export type ModeratorDecision = (typeof MODERATOR_DECISIONS)[number];

export const moderatorDecisionSchema = z
  .object({
    decision: z.enum(MODERATOR_DECISIONS),
    reason: z.string().trim().min(20, "Give a reason of at least a sentence.").max(4000),
    /** Required when verifying: how the moderator checked the finding. */
    method: z.enum(VERIFICATION_METHODS).optional(),
  })
  .superRefine((value, ctx) => {
    if (value.decision === "verify" && !value.method) {
      ctx.addIssue({ code: "custom", path: ["method"], message: "Choose the review method." });
    }
  });

const DECISION_TARGET: Record<ModeratorDecision, FindingStatus> = {
  start_review: "under_review",
  verify: "verified",
  reject: "rejected",
  dispute: "disputed",
  reopen: "under_review",
};

const DECISION_ACTION = {
  start_review: "review_finding",
  verify: "verify_finding",
  reject: "reject_finding",
  dispute: "dispute_finding",
  reopen: "review_finding",
} as const;

/**
 * A moderator's decision on a finding. This is the only route to `verified`,
 * and it is refused unless the field's verification standard is met.
 * Disputing a verified finding revokes the verification.
 */
export async function decideFinding(
  maybeActor: MaybeActor,
  findingId: string,
  input: unknown,
  db: Db = getDb(),
): Promise<{ status: FindingStatus }> {
  const actor = requireModerator(maybeActor);
  const parsed = moderatorDecisionSchema.safeParse(input);
  if (!parsed.success) {
    throw validationFailed("Please fix the highlighted fields.", fieldErrorsFrom(parsed.error));
  }
  const data = parsed.data;
  const target = DECISION_TARGET[data.decision];

  return db.transaction(async (tx) => {
    const [finding] = await tx.select().from(findings).where(eq(findings.id, findingId)).for("update");
    if (!finding || finding.removedAt) throw notFound("Finding");
    assertFindingTransition(finding.status, target);

    let verificationRecordId: string | null = null;
    if (data.decision === "verify") {
      const standard = await loadStandard(tx, finding.campaignId);
      const tally = await loadTally(tx, finding, standard);
      const readiness = verificationReadiness({
        status: finding.status,
        authorUserId: finding.authorUserId,
        moderatorUserId: actor.userId,
        method: data.method!,
        tally,
        standard,
      });
      if (!readiness.eligible) {
        throw new DomainError(
          "forbidden",
          `This finding does not meet the verification standard yet. ${readiness.unmet.join(" ")}`,
          403,
          { unmet: readiness.unmet },
        );
      }
      // The moderator's own review is part of the permanent record.
      const [record] = await tx
        .insert(verificationRecords)
        .values({
          findingId: finding.id,
          campaignId: finding.campaignId,
          reviewerUserId: actor.userId,
          reviewerKind: "moderator",
          method: data.method!,
          outcome: "corroborates",
          comments: tidyMultiline(data.reason),
          createdAt: now(),
        })
        .returning({ id: verificationRecords.id });
      verificationRecordId = record!.id;
    }

    const revoking = finding.status === "verified" && target !== "verified";
    await changeFindingStatus(tx, finding, {
      to: target,
      actorUserId: actor.userId,
      reason: data.reason,
      verificationRecordId,
      isSimulated: finding.isSimulated,
    });
    await tx.insert(moderationActions).values({
      moderatorId: actor.userId,
      action: revoking ? "revoke_verification" : DECISION_ACTION[data.decision],
      subjectType: "finding",
      subjectId: finding.id,
      campaignId: finding.campaignId,
      reason: data.reason,
      metadata: { from: finding.status, to: target, method: data.method ?? null },
    });
    return { status: target };
  });
}

export type VerificationContext = {
  standard: VerificationStandard & { guidance: string; categoryName: string };
  tally: ReviewTally;
};

/** The standard and current tally for a finding, for display. */
export async function getVerificationContext(
  campaignId: string,
  findingNumber: number,
  db: Db = getDb(),
): Promise<VerificationContext | null> {
  const finding = await requireFinding(db, campaignId, findingNumber).catch(() => null);
  if (!finding) return null;
  const [category] = await db
    .select({
      acceptedMethods: categories.acceptedMethods,
      minIndependentCorroborations: categories.minIndependentCorroborations,
      guidance: categories.verificationGuidance,
      categoryName: categories.name,
    })
    .from(campaigns)
    .innerJoin(categories, eq(categories.id, campaigns.categoryId))
    .where(eq(campaigns.id, campaignId));
  if (!category) return null;
  const tally = await loadTally(db, finding, category);
  return { standard: category, tally };
}

/** What a moderator would still need before verifying with a given method. */
export async function previewVerification(
  moderatorUserId: string,
  findingId: string,
  method: VerificationMethod,
  db: Db = getDb(),
): Promise<VerificationReadiness> {
  const [finding] = await db.select().from(findings).where(eq(findings.id, findingId));
  if (!finding) return { eligible: false, unmet: ["Finding not found."] };
  const standard = await loadStandard(db, finding.campaignId);
  const tally = await loadTally(db, finding, standard);
  return verificationReadiness({
    status: finding.status,
    authorUserId: finding.authorUserId,
    moderatorUserId,
    method,
    tally,
    standard,
  });
}

export type ReviewQueueItem = {
  findingId: string;
  number: number;
  title: string;
  summary: string;
  status: FindingStatus;
  isSimulated: boolean;
  createdAt: string;
  campaign: { number: number; slug: string; title: string; categoryName: string };
  corroborations: number;
  refutations: number;
  /** A verified finding that has since been challenged. */
  challenged: boolean;
};

/** Findings waiting on a moderator: corroborated, under review, disputed or challenged. */
export async function listReviewQueue(
  maybeActor: MaybeActor,
  db: Db = getDb(),
): Promise<ReviewQueueItem[]> {
  requireModerator(maybeActor);
  const refutations = sql<number>`(
    select count(distinct v.reviewer_user_id) from verification_records v
    where v.finding_id = ${findings.id} and v.outcome = 'refutes'
      and v.reviewer_user_id <> ${findings.authorUserId})`;
  const corroborations = sql<number>`(
    select count(distinct v.reviewer_user_id) from verification_records v
    where v.finding_id = ${findings.id} and v.outcome = 'corroborates'
      and v.reviewer_user_id <> ${findings.authorUserId})`;

  const rows = await db
    .select({
      findingId: findings.id,
      number: findings.number,
      title: findings.title,
      summary: findings.summary,
      status: findings.status,
      isSimulated: findings.isSimulated,
      createdAt: findings.createdAt,
      campaignNumber: campaigns.number,
      campaignSlug: campaigns.slug,
      campaignTitle: campaigns.title,
      categoryName: categories.name,
      corroborations: corroborations.mapWith(Number),
      refutations: refutations.mapWith(Number),
    })
    .from(findings)
    .innerJoin(campaigns, eq(campaigns.id, findings.campaignId))
    .innerJoin(categories, eq(categories.id, campaigns.categoryId))
    .where(
      and(
        isNull(findings.removedAt),
        inArray(campaigns.status, ["published", "archived", "suspended"]),
        sql`(${findings.status} in ('corroborated', 'under_review', 'disputed')
          or (${findings.status} = 'verified' and ${refutations} > 0))`,
      ),
    )
    .orderBy(asc(findings.createdAt))
    .limit(200);

  return rows.map((row) => ({
    findingId: row.findingId,
    number: row.number,
    title: row.title,
    summary: row.summary,
    status: row.status,
    isSimulated: row.isSimulated,
    createdAt: row.createdAt.toISOString(),
    campaign: {
      number: row.campaignNumber!,
      slug: row.campaignSlug!,
      title: row.campaignTitle,
      categoryName: row.categoryName,
    },
    corroborations: row.corroborations,
    refutations: row.refutations,
    challenged: row.status === "verified" && row.refutations > 0,
  }));
}

export async function listFindingModerationHistory(findingId: string, db: Db = getDb()) {
  return db
    .select()
    .from(moderationActions)
    .where(and(eq(moderationActions.subjectType, "finding"), eq(moderationActions.subjectId, findingId)))
    .orderBy(desc(moderationActions.createdAt));
}
