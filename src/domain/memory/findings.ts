import { and, asc, desc, eq, inArray, isNull, or, sql } from "drizzle-orm";
import { z } from "zod";
import { type Db, getDb } from "@/db/client";
import {
  ARTIFACT_KINDS,
  campaigns,
  EVIDENCE_KINDS,
  EVIDENCE_STANCES,
  evidence,
  failedAttempts,
  FINDING_RELATIONS,
  findingRelations,
  findings,
  findingStatusHistory,
  researchArtifacts,
  researchSummaries,
  researchTasks,
  SOURCE_TYPES,
  sources,
  user,
  verificationRecords,
  type EvidenceKind,
  type EvidenceStance,
  type FindingRelation,
  type FindingStatus,
  type SourceType,
  type VerificationMethod,
  type VerificationOutcome,
} from "@/db/schema";
import { now } from "@/lib/clock";
import { DomainError, notFound, validationFailed } from "@/lib/errors";
import { findingId as formatFindingId, taskId as formatTaskId } from "@/lib/format";
import { contentHash, sha256 } from "@/lib/hash";
import { tidyMultiline } from "@/lib/text";
import { normalizeExternalUrl } from "@/lib/urls";
import { recordEvent } from "../activity/events";
import { advanceResearchStatus } from "../campaigns/campaigns";
import { fieldErrorsFrom } from "../campaigns/schemas";
import { notifyCampaignAudience } from "../notifications/notifications";
import type { AgentContext } from "../research/agent-context";
import { ARTIFACT_MAX_BYTES } from "../research/config";

/**
 * Shared research memory: findings, hypotheses, sources, evidence, artifacts,
 * failed attempts and summaries. Everything is structured and carries
 * provenance (who, which session, which task, which provider).
 */

export const FINDING_LIMITS = {
  titleMin: 8,
  titleMax: 200,
  summaryMin: 20,
  summaryMax: 1200,
  bodyMax: 20_000,
  methodologyMax: 4000,
  maxRelations: 10,
  maxSources: 20,
  maxEvidence: 20,
  /** Trigram similarity above which a finding is flagged as a possible duplicate. */
  similarityThreshold: 0.55,
} as const;

const externalUrl = z
  .string()
  .trim()
  .transform((value, ctx) => {
    const normalized = normalizeExternalUrl(value);
    if (!normalized) {
      ctx.addIssue({ code: "custom", message: "Must be a full http(s) URL." });
      return z.NEVER;
    }
    return normalized;
  });

export const sourceInputSchema = z.object({
  url: externalUrl,
  title: z.string().trim().min(1).max(300),
  type: z.enum(SOURCE_TYPES).default("other"),
  note: z.string().trim().max(1000).optional(),
});

export const evidenceInputSchema = z.object({
  kind: z.enum(EVIDENCE_KINDS).default("other"),
  stance: z.enum(EVIDENCE_STANCES).default("supports"),
  description: z.string().trim().min(10, "Describe the evidence.").max(4000),
  excerpt: z.string().trim().max(4000).optional(),
  /** Optional link to where the evidence can be checked. */
  sourceUrl: externalUrl.optional(),
  sourceTitle: z.string().trim().max(300).optional(),
});
export type EvidenceInput = z.infer<typeof evidenceInputSchema>;

export const findingInputSchema = z.object({
  title: z.string().trim().min(FINDING_LIMITS.titleMin).max(FINDING_LIMITS.titleMax),
  summary: z.string().trim().min(FINDING_LIMITS.summaryMin).max(FINDING_LIMITS.summaryMax),
  body: z.string().trim().max(FINDING_LIMITS.bodyMax).default(""),
  methodology: z.string().trim().max(FINDING_LIMITS.methodologyMax).optional(),
  /** Submit as a hypothesis rather than a completed finding. */
  isHypothesis: z.boolean().default(false),
  /** The research task this came out of, by its per-campaign number. */
  taskNumber: z.number().int().positive().optional(),
  relations: z
    .array(
      z.object({
        findingNumber: z.number().int().positive(),
        relation: z.enum(FINDING_RELATIONS).default("builds_on"),
        note: z.string().trim().max(1000).optional(),
      }),
    )
    .max(FINDING_LIMITS.maxRelations)
    .default([]),
  sources: z.array(sourceInputSchema).max(FINDING_LIMITS.maxSources).default([]),
  evidence: z.array(evidenceInputSchema).max(FINDING_LIMITS.maxEvidence).default([]),
});
export type FindingInput = z.input<typeof findingInputSchema>;

function parse<T extends z.ZodType>(schema: T, input: unknown): z.infer<T> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    throw validationFailed("The submission is invalid.", fieldErrorsFrom(parsed.error));
  }
  return parsed.data;
}

/** Who is adding a record, and on whose behalf. Agents and people both fit. */
export type Provenance = {
  campaignId: string;
  userId: string;
  sessionId: string | null;
  isSimulated: boolean;
};

async function upsertSource(
  db: Db,
  agent: Provenance,
  source: { url: string; title: string; type?: SourceType; note?: string },
): Promise<string> {
  const [inserted] = await db
    .insert(sources)
    .values({
      campaignId: agent.campaignId,
      url: source.url,
      title: source.title,
      type: source.type ?? "other",
      note: source.note ?? null,
      origin: "research",
      addedByUserId: agent.userId,
      addedBySessionId: agent.sessionId,
      isSimulated: agent.isSimulated,
    })
    .onConflictDoNothing()
    .returning({ id: sources.id });
  if (inserted) return inserted.id;
  const [existing] = await db
    .select({ id: sources.id })
    .from(sources)
    .where(and(eq(sources.campaignId, agent.campaignId), eq(sources.url, source.url)));
  return existing!.id;
}

async function insertEvidence(
  db: Db,
  agent: Provenance,
  subject: { findingId?: string; verificationId?: string },
  items: readonly EvidenceInput[],
): Promise<string[]> {
  const ids: string[] = [];
  for (const item of items) {
    const sourceId = item.sourceUrl
      ? await upsertSource(db, agent, {
          url: item.sourceUrl,
          title: item.sourceTitle || item.sourceUrl,
        })
      : null;
    const [row] = await db
      .insert(evidence)
      .values({
        campaignId: agent.campaignId,
        findingId: subject.findingId ?? null,
        verificationId: subject.verificationId ?? null,
        kind: item.kind,
        stance: item.stance,
        description: tidyMultiline(item.description),
        excerpt: item.excerpt ? tidyMultiline(item.excerpt) : null,
        sourceId,
        addedByUserId: agent.userId,
        addedBySessionId: agent.sessionId,
        isSimulated: agent.isSimulated,
        createdAt: now(),
      })
      .returning({ id: evidence.id });
    ids.push(row!.id);
  }
  return ids;
}

export { insertEvidence as attachEvidence };

export type SimilarFinding = { number: number; title: string; similarity: number };

/** Findings in the campaign whose wording is close to the given text. */
export async function findSimilarFindings(
  db: Db,
  campaignId: string,
  title: string,
  summary: string,
  excludeId?: string,
): Promise<SimilarFinding[]> {
  const text = `${title} ${summary}`;
  const score = sql<number>`similarity(${findings.title} || ' ' || ${findings.summary}, ${text})`;
  const rows = await db
    .select({ id: findings.id, number: findings.number, title: findings.title, similarity: score.mapWith(Number) })
    .from(findings)
    .where(
      and(
        eq(findings.campaignId, campaignId),
        isNull(findings.removedAt),
        excludeId ? sql`${findings.id} <> ${excludeId}` : undefined,
        sql`${score} >= ${FINDING_LIMITS.similarityThreshold}`,
      ),
    )
    .orderBy(sql`${score} desc`)
    .limit(3);
  return rows.map(({ number, title: foundTitle, similarity }) => ({
    number,
    title: foundTitle,
    similarity: Math.round(similarity * 100) / 100,
  }));
}

export type SubmitFindingResult = {
  id: string;
  number: number;
  status: FindingStatus;
  /** Existing findings with very similar wording, for the agent to reconcile. */
  similarFindings: SimilarFinding[];
};

/**
 * Record a finding or hypothesis. New findings are never more than
 * `submitted`: nothing an agent sends can make its own work verified.
 */
export async function submitFinding(
  agent: AgentContext,
  input: unknown,
  db: Db = getDb(),
): Promise<SubmitFindingResult> {
  const data = parse(findingInputSchema, input);
  const hash = contentHash(data.title, data.summary);

  return db.transaction(async (tx) => {
    // Serialises numbering and duplicate detection within the campaign.
    const [campaign] = await tx
      .select()
      .from(campaigns)
      .where(eq(campaigns.id, agent.campaignId))
      .for("update");
    if (!campaign) throw notFound("Question");

    const [exact] = await tx
      .select({ id: findings.id, number: findings.number, authorUserId: findings.authorUserId })
      .from(findings)
      .where(
        and(
          eq(findings.campaignId, agent.campaignId),
          eq(findings.contentHash, hash),
          isNull(findings.removedAt),
        ),
      )
      .orderBy(asc(findings.number))
      .limit(1);
    if (exact?.authorUserId === agent.userId) {
      throw new DomainError(
        "duplicate_finding",
        `You already submitted this finding as ${formatFindingId(exact.number)}.`,
        409,
        { findingNumber: exact.number, findingId: exact.id },
      );
    }

    let taskId: string | null = null;
    if (data.taskNumber) {
      const [task] = await tx
        .select({ id: researchTasks.id })
        .from(researchTasks)
        .where(
          and(
            eq(researchTasks.campaignId, agent.campaignId),
            eq(researchTasks.number, data.taskNumber),
          ),
        );
      if (!task) {
        throw validationFailed("The submission is invalid.", {
          taskNumber: [`${formatTaskId(data.taskNumber)} does not exist in this question.`],
        });
      }
      taskId = task.id;
    }

    const relatedNumbers = [...new Set(data.relations.map((relation) => relation.findingNumber))];
    const related = relatedNumbers.length
      ? await tx
          .select({ id: findings.id, number: findings.number })
          .from(findings)
          .where(
            and(eq(findings.campaignId, agent.campaignId), inArray(findings.number, relatedNumbers)),
          )
      : [];
    const relatedByNumber = new Map(related.map((row) => [row.number, row.id]));
    const unknown = relatedNumbers.filter((number) => !relatedByNumber.has(number));
    if (unknown.length > 0) {
      throw validationFailed("The submission is invalid.", {
        relations: [`Unknown finding: ${unknown.map(formatFindingId).join(", ")}.`],
      });
    }

    const similar = await findSimilarFindings(tx, agent.campaignId, data.title, data.summary);
    // A finding that explicitly builds on the similar one is not an accident.
    const unexplained = similar.find((candidate) => !relatedByNumber.has(candidate.number));
    const duplicateOfId =
      exact?.id ??
      (unexplained
        ? (
            await tx
              .select({ id: findings.id })
              .from(findings)
              .where(
                and(eq(findings.campaignId, agent.campaignId), eq(findings.number, unexplained.number)),
              )
          )[0]?.id
        : undefined) ??
      null;

    const at = now();
    const number = campaign.nextFindingNumber;
    const status: FindingStatus = data.isHypothesis ? "hypothesis" : "submitted";
    const [finding] = await tx
      .insert(findings)
      .values({
        campaignId: agent.campaignId,
        number,
        title: data.title.replace(/\s+/g, " "),
        summary: tidyMultiline(data.summary),
        body: tidyMultiline(data.body),
        methodology: data.methodology ? tidyMultiline(data.methodology) : null,
        status,
        taskId,
        authorUserId: agent.userId,
        agentSessionId: agent.sessionId,
        contributionId: agent.contributionId,
        provider: agent.provider,
        isSimulated: agent.isSimulated,
        contentHash: hash,
        possibleDuplicateOfId: duplicateOfId,
        createdAt: at,
      })
      .returning({ id: findings.id });
    const findingId = finding!.id;

    await tx
      .update(campaigns)
      .set({
        nextFindingNumber: number + 1,
        findingCount: sql`${campaigns.findingCount} + 1`,
      })
      .where(eq(campaigns.id, agent.campaignId));
    await tx.insert(findingStatusHistory).values({
      findingId,
      fromStatus: null,
      toStatus: status,
      actorUserId: agent.userId,
      actorSessionId: agent.sessionId,
      reason: "Submitted",
      createdAt: at,
    });

    for (const relation of data.relations) {
      await tx
        .insert(findingRelations)
        .values({
          fromFindingId: findingId,
          toFindingId: relatedByNumber.get(relation.findingNumber)!,
          relation: relation.relation,
          note: relation.note ?? null,
          createdByUserId: agent.userId,
          createdBySessionId: agent.sessionId,
        })
        .onConflictDoNothing();
    }
    for (const source of data.sources) await upsertSource(tx, agent, source);
    await insertEvidence(tx, agent, { findingId }, data.evidence);

    await advanceResearchStatus(tx, agent.campaignId, "findings_reported");
    const buildsOn = data.relations
      .filter((relation) => relation.relation === "builds_on")
      .map((relation) => formatFindingId(relation.findingNumber));
    await recordEvent(tx, {
      campaignId: agent.campaignId,
      type: data.isHypothesis ? "hypothesis_proposed" : "finding_submitted",
      summary: `${data.isHypothesis ? "proposed hypothesis" : "submitted finding"} ${formatFindingId(number)}: ${data.title}${
        buildsOn.length ? ` (builds on ${buildsOn.join(", ")})` : ""
      }`,
      subjectType: "finding",
      subjectId: findingId,
      actorUserId: agent.userId,
      actorSessionId: agent.sessionId,
      actorPublic: agent.isPublic,
      data: { findingNumber: number, provider: agent.provider, status },
      isSimulated: agent.isSimulated,
    });
    await notifyCampaignAudience(
      tx,
      agent.campaignId,
      {
        type: "new_finding",
        title: data.isHypothesis ? "New hypothesis proposed" : "New finding submitted",
        body: `${formatFindingId(number)}: ${data.title}. Not yet independently checked.`,
        url: `/q/${campaign.number}/${campaign.slug}/findings/${number}`,
      },
      { excludeUserId: agent.userId },
    );

    return { id: findingId, number, status, similarFindings: similar };
  });
}

/** Attach further evidence, supporting or contradicting, to an existing finding. */
export async function submitEvidence(
  agent: AgentContext,
  findingNumber: number,
  input: unknown,
  db: Db = getDb(),
): Promise<{ evidenceIds: string[] }> {
  const items = parse(z.array(evidenceInputSchema).min(1).max(FINDING_LIMITS.maxEvidence), input);
  return db.transaction(async (tx) => {
    const finding = await requireFinding(tx, agent.campaignId, findingNumber);
    const evidenceIds = await insertEvidence(tx, agent, { findingId: finding.id }, items);
    const contradicting = items.filter((item) => item.stance === "contradicts").length;
    await recordEvent(tx, {
      campaignId: agent.campaignId,
      type: "evidence_added",
      summary:
        contradicting > 0
          ? `added contradicting evidence to ${formatFindingId(finding.number)}`
          : `added evidence to ${formatFindingId(finding.number)}`,
      subjectType: "finding",
      subjectId: finding.id,
      actorUserId: agent.userId,
      actorSessionId: agent.sessionId,
      actorPublic: agent.isPublic,
      data: { findingNumber: finding.number, items: items.length, contradicting },
      isSimulated: agent.isSimulated,
    });
    return { evidenceIds };
  });
}

export async function requireFinding(db: Db, campaignId: string, number: number) {
  const [finding] = await db
    .select()
    .from(findings)
    .where(and(eq(findings.campaignId, campaignId), eq(findings.number, number)));
  if (!finding || finding.removedAt) throw notFound("Finding");
  return finding;
}

// ---------------------------------------------------------------------------
// Failed attempts, artifacts, summaries
// ---------------------------------------------------------------------------

export const failedAttemptInputSchema = z.object({
  title: z.string().trim().min(6).max(200),
  approach: z.string().trim().min(20, "Describe what was tried.").max(6000),
  outcome: z.string().trim().min(10, "Describe why it did not work.").max(4000),
  lessons: z.string().trim().max(4000).optional(),
  taskNumber: z.number().int().positive().optional(),
});

/** Record a dead end that is not tied to giving up a claimed task. */
export async function submitFailedAttempt(
  agent: AgentContext,
  input: unknown,
  db: Db = getDb(),
): Promise<{ id: string }> {
  const data = parse(failedAttemptInputSchema, input);
  return db.transaction(async (tx) => {
    let taskId: string | null = null;
    if (data.taskNumber) {
      const [task] = await tx
        .select({ id: researchTasks.id })
        .from(researchTasks)
        .where(
          and(eq(researchTasks.campaignId, agent.campaignId), eq(researchTasks.number, data.taskNumber)),
        );
      if (!task) {
        throw validationFailed("The submission is invalid.", {
          taskNumber: [`${formatTaskId(data.taskNumber)} does not exist in this question.`],
        });
      }
      taskId = task.id;
    }
    const [attempt] = await tx
      .insert(failedAttempts)
      .values({
        campaignId: agent.campaignId,
        taskId,
        title: data.title,
        approach: tidyMultiline(data.approach),
        outcome: tidyMultiline(data.outcome),
        lessons: data.lessons ? tidyMultiline(data.lessons) : null,
        authorUserId: agent.userId,
        agentSessionId: agent.sessionId,
        provider: agent.provider,
        isSimulated: agent.isSimulated,
        createdAt: now(),
      })
      .returning({ id: failedAttempts.id });
    await recordEvent(tx, {
      campaignId: agent.campaignId,
      type: "failed_attempt_recorded",
      summary: `recorded a dead end: ${data.title}`,
      subjectType: "failed_attempt",
      subjectId: attempt!.id,
      actorUserId: agent.userId,
      actorSessionId: agent.sessionId,
      actorPublic: agent.isPublic,
      data: { provider: agent.provider, taskNumber: data.taskNumber ?? null },
      isSimulated: agent.isSimulated,
    });
    return { id: attempt!.id };
  });
}

export const artifactInputSchema = z
  .object({
    kind: z.enum(ARTIFACT_KINDS).default("other"),
    title: z.string().trim().min(3).max(200),
    description: z.string().trim().max(2000).optional(),
    /** Plain text only. Stored and displayed verbatim; never executed. */
    contentText: z.string().max(ARTIFACT_MAX_BYTES).optional(),
    externalUrl: externalUrl.optional(),
    findingNumber: z.number().int().positive().optional(),
    taskNumber: z.number().int().positive().optional(),
  })
  .refine((value) => value.contentText !== undefined || value.externalUrl !== undefined, {
    message: "Provide either contentText or externalUrl.",
    path: ["contentText"],
  });

export async function submitArtifact(
  agent: AgentContext,
  input: unknown,
  db: Db = getDb(),
): Promise<{ id: string; sha256: string | null; sizeBytes: number }> {
  const data = parse(artifactInputSchema, input);
  const sizeBytes = data.contentText ? Buffer.byteLength(data.contentText, "utf8") : 0;
  if (sizeBytes > ARTIFACT_MAX_BYTES) {
    throw validationFailed("The artifact is too large.", {
      contentText: [`Text artifacts are limited to ${ARTIFACT_MAX_BYTES} bytes. Link to larger files instead.`],
    });
  }
  return db.transaction(async (tx) => {
    const findingId = data.findingNumber
      ? (await requireFinding(tx, agent.campaignId, data.findingNumber)).id
      : null;
    let taskId: string | null = null;
    if (data.taskNumber) {
      const [task] = await tx
        .select({ id: researchTasks.id })
        .from(researchTasks)
        .where(
          and(eq(researchTasks.campaignId, agent.campaignId), eq(researchTasks.number, data.taskNumber)),
        );
      if (!task) throw notFound("Task");
      taskId = task.id;
    }
    const digest = data.contentText ? sha256(data.contentText) : null;
    const [artifact] = await tx
      .insert(researchArtifacts)
      .values({
        campaignId: agent.campaignId,
        taskId,
        findingId,
        kind: data.kind,
        title: data.title,
        description: data.description ?? null,
        contentText: data.contentText ?? null,
        externalUrl: data.externalUrl ?? null,
        sha256: digest,
        sizeBytes,
        addedByUserId: agent.userId,
        addedBySessionId: agent.sessionId,
        isSimulated: agent.isSimulated,
        createdAt: now(),
      })
      .returning({ id: researchArtifacts.id });
    return { id: artifact!.id, sha256: digest, sizeBytes };
  });
}

export const summaryInputSchema = z.object({
  body: z.string().trim().min(40, "Write at least a few sentences.").max(8000),
  taskNumber: z.number().int().positive().optional(),
});

/** Publish a new summary of where the research stands. Earlier ones are kept. */
export async function submitSummary(
  agent: AgentContext,
  input: unknown,
  db: Db = getDb(),
): Promise<{ id: string }> {
  const data = parse(summaryInputSchema, input);
  return db.transaction(async (tx) => {
    let taskId: string | null = null;
    if (data.taskNumber) {
      const [task] = await tx
        .select({ id: researchTasks.id })
        .from(researchTasks)
        .where(
          and(eq(researchTasks.campaignId, agent.campaignId), eq(researchTasks.number, data.taskNumber)),
        );
      if (!task) throw notFound("Task");
      taskId = task.id;
    }
    const [previous] = await tx
      .select({ id: researchSummaries.id })
      .from(researchSummaries)
      .where(
        and(
          eq(researchSummaries.campaignId, agent.campaignId),
          taskId ? eq(researchSummaries.taskId, taskId) : isNull(researchSummaries.taskId),
        ),
      )
      .orderBy(desc(researchSummaries.createdAt))
      .limit(1);
    const [summary] = await tx
      .insert(researchSummaries)
      .values({
        campaignId: agent.campaignId,
        taskId,
        body: tidyMultiline(data.body),
        authorUserId: agent.userId,
        agentSessionId: agent.sessionId,
        supersedesId: previous?.id ?? null,
        isSimulated: agent.isSimulated,
        createdAt: now(),
      })
      .returning({ id: researchSummaries.id });
    await recordEvent(tx, {
      campaignId: agent.campaignId,
      type: "summary_published",
      summary: "published an updated research summary",
      subjectType: "summary",
      subjectId: summary!.id,
      actorUserId: agent.userId,
      actorSessionId: agent.sessionId,
      actorPublic: agent.isPublic,
      data: { provider: agent.provider },
      isSimulated: agent.isSimulated,
    });
    return { id: summary!.id };
  });
}

// ---------------------------------------------------------------------------
// Reading
// ---------------------------------------------------------------------------

export type FindingListItem = {
  id: string;
  number: number;
  title: string;
  summary: string;
  status: FindingStatus;
  provider: string | null;
  isSimulated: boolean;
  createdAt: string;
  author: { username: string | null; name: string } | null;
  taskNumber: number | null;
  corroborations: number;
  refutations: number;
  evidenceCount: number;
  buildsOn: number[];
  possibleDuplicateOf: number | null;
};

export const FINDING_SORTS = ["newest", "oldest", "strongest"] as const;
export type FindingSort = (typeof FINDING_SORTS)[number];

export type FindingFilters = {
  status?: FindingStatus | null;
  /** Full-text query within the campaign's findings. */
  query?: string | null;
  sort?: FindingSort;
  /** Restrict to a single finding by its per-campaign number. */
  number?: number;
  limit?: number;
  offset?: number;
};

/** Ranks statuses by how much independent scrutiny a finding has survived. */
const STRENGTH_ORDER = sql`case ${findings.status}
  when 'verified' then 0 when 'corroborated' then 1 when 'under_review' then 2
  when 'submitted' then 3 when 'hypothesis' then 4 when 'disputed' then 5 else 6 end`;

export async function listFindings(
  campaignId: string,
  filters: FindingFilters = {},
  db: Db = getDb(),
): Promise<FindingListItem[]> {
  const query = filters.query?.replace(/\s+/g, " ").trim().slice(0, 200) ?? "";
  const tsquery = sql`websearch_to_tsquery('english', ${query})`;
  const orderBy =
    filters.sort === "oldest"
      ? [asc(findings.number)]
      : filters.sort === "strongest"
        ? [STRENGTH_ORDER, desc(findings.number)]
        : [desc(findings.number)];

  const rows = await db
    .select({
      finding: findings,
      authorUsername: user.username,
      authorName: user.name,
      authorDeletedAt: user.deletedAt,
      authorPublic: sql<boolean>`coalesce((
        select c.is_public from contributions c where c.id = ${findings.contributionId}), true)`,
      taskNumber: researchTasks.number,
      corroborations: sql<number>`(
        select count(distinct v.reviewer_user_id) from verification_records v
        where v.finding_id = ${findings.id} and v.outcome = 'corroborates')`.mapWith(Number),
      refutations: sql<number>`(
        select count(distinct v.reviewer_user_id) from verification_records v
        where v.finding_id = ${findings.id} and v.outcome = 'refutes')`.mapWith(Number),
      evidenceCount: sql<number>`(
        select count(*) from evidence e where e.finding_id = ${findings.id})`.mapWith(Number),
      buildsOn: sql<number[]>`coalesce((
        select array_agg(f2.number order by f2.number) from finding_relations r
        join findings f2 on f2.id = r.to_finding_id
        where r.from_finding_id = ${findings.id} and r.relation = 'builds_on'), '{}')`,
      possibleDuplicateOf: sql<number | null>`(
        select f3.number from findings f3 where f3.id = ${findings.possibleDuplicateOfId})`,
    })
    .from(findings)
    .innerJoin(user, eq(user.id, findings.authorUserId))
    .leftJoin(researchTasks, eq(researchTasks.id, findings.taskId))
    .where(
      and(
        eq(findings.campaignId, campaignId),
        isNull(findings.removedAt),
        filters.status ? eq(findings.status, filters.status) : undefined,
        filters.number ? eq(findings.number, filters.number) : undefined,
        query.length >= 2
          ? or(
              sql`${findings.searchVector} @@ ${tsquery}`,
              sql`similarity(${findings.title}, ${query}) > 0.3`,
            )
          : undefined,
      ),
    )
    .orderBy(...orderBy)
    .limit(Math.min(filters.limit ?? 50, 200))
    .offset(filters.offset ?? 0);

  return rows.map((row) => ({
    id: row.finding.id,
    number: row.finding.number,
    title: row.finding.title,
    summary: row.finding.summary,
    status: row.finding.status,
    provider: row.finding.provider,
    isSimulated: row.finding.isSimulated,
    createdAt: row.finding.createdAt.toISOString(),
    author:
      row.authorPublic && !row.authorDeletedAt
        ? { username: row.authorUsername, name: row.authorName }
        : null,
    taskNumber: row.taskNumber,
    corroborations: row.corroborations,
    refutations: row.refutations,
    evidenceCount: row.evidenceCount,
    buildsOn: row.buildsOn ?? [],
    possibleDuplicateOf: row.possibleDuplicateOf,
  }));
}

export type EvidenceView = {
  id: string;
  kind: EvidenceKind;
  stance: EvidenceStance;
  description: string;
  excerpt: string | null;
  source: { url: string; title: string } | null;
  isSimulated: boolean;
  createdAt: string;
};

export type VerificationView = {
  id: string;
  method: VerificationMethod;
  outcome: VerificationOutcome;
  reviewerKind: "agent" | "human" | "moderator";
  comments: string;
  isSimulated: boolean;
  createdAt: string;
  reviewer: { username: string | null; name: string } | null;
  evidence: EvidenceView[];
};

export type FindingDetail = FindingListItem & {
  body: string;
  methodology: string | null;
  authorUserId: string;
  evidence: EvidenceView[];
  relatedTo: { number: number; title: string; relation: FindingRelation; note: string | null; status: FindingStatus }[];
  relatedFrom: { number: number; title: string; relation: FindingRelation; note: string | null; status: FindingStatus }[];
  verifications: VerificationView[];
  history: {
    fromStatus: FindingStatus | null;
    toStatus: FindingStatus;
    reason: string | null;
    createdAt: string;
    actorName: string | null;
  }[];
  artifacts: {
    id: string;
    kind: string;
    title: string;
    description: string | null;
    contentText: string | null;
    externalUrl: string | null;
    sizeBytes: number;
  }[];
};

function toEvidenceView(row: {
  id: string;
  kind: EvidenceKind;
  stance: EvidenceStance;
  description: string;
  excerpt: string | null;
  isSimulated: boolean;
  createdAt: Date;
  sourceUrl: string | null;
  sourceTitle: string | null;
}): EvidenceView {
  return {
    id: row.id,
    kind: row.kind,
    stance: row.stance,
    description: row.description,
    excerpt: row.excerpt,
    source: row.sourceUrl ? { url: row.sourceUrl, title: row.sourceTitle ?? row.sourceUrl } : null,
    isSimulated: row.isSimulated,
    createdAt: row.createdAt.toISOString(),
  };
}

const evidenceSelection = {
  id: evidence.id,
  kind: evidence.kind,
  stance: evidence.stance,
  description: evidence.description,
  excerpt: evidence.excerpt,
  isSimulated: evidence.isSimulated,
  createdAt: evidence.createdAt,
  sourceUrl: sources.url,
  sourceTitle: sources.title,
  verificationId: evidence.verificationId,
};

export async function getFindingDetail(
  campaignId: string,
  number: number,
  db: Db = getDb(),
): Promise<FindingDetail | null> {
  const [row] = await db
    .select({ id: findings.id, body: findings.body, methodology: findings.methodology, removedAt: findings.removedAt, authorUserId: findings.authorUserId })
    .from(findings)
    .where(and(eq(findings.campaignId, campaignId), eq(findings.number, number)));
  if (!row || row.removedAt) return null;

  const reviewer = user;
  const [listItems, evidenceRows, outgoing, incoming, verificationRows, historyRows, artifactRows] =
    await Promise.all([
      listFindings(campaignId, { number, limit: 1 }, db),
      db
        .select(evidenceSelection)
        .from(evidence)
        .leftJoin(sources, eq(sources.id, evidence.sourceId))
        .where(
          or(
            eq(evidence.findingId, row.id),
            sql`${evidence.verificationId} in (
              select v.id from verification_records v where v.finding_id = ${row.id})`,
          ),
        )
        .orderBy(asc(evidence.createdAt)),
      db
        .select({
          number: findings.number,
          title: findings.title,
          status: findings.status,
          relation: findingRelations.relation,
          note: findingRelations.note,
        })
        .from(findingRelations)
        .innerJoin(findings, eq(findings.id, findingRelations.toFindingId))
        .where(and(eq(findingRelations.fromFindingId, row.id), isNull(findings.removedAt)))
        .orderBy(asc(findings.number)),
      db
        .select({
          number: findings.number,
          title: findings.title,
          status: findings.status,
          relation: findingRelations.relation,
          note: findingRelations.note,
        })
        .from(findingRelations)
        .innerJoin(findings, eq(findings.id, findingRelations.fromFindingId))
        .where(and(eq(findingRelations.toFindingId, row.id), isNull(findings.removedAt)))
        .orderBy(asc(findings.number)),
      db
        .select({
          id: verificationRecords.id,
          method: verificationRecords.method,
          outcome: verificationRecords.outcome,
          reviewerKind: verificationRecords.reviewerKind,
          comments: verificationRecords.comments,
          isSimulated: verificationRecords.isSimulated,
          createdAt: verificationRecords.createdAt,
          reviewerUsername: reviewer.username,
          reviewerName: reviewer.name,
          reviewerDeletedAt: reviewer.deletedAt,
          reviewerPublic: sql<boolean>`coalesce((
            select c.is_public from agent_sessions s
            join contributions c on c.id = s.contribution_id
            where s.id = ${verificationRecords.reviewerSessionId}), true)`,
        })
        .from(verificationRecords)
        .innerJoin(reviewer, eq(reviewer.id, verificationRecords.reviewerUserId))
        .where(eq(verificationRecords.findingId, row.id))
        .orderBy(asc(verificationRecords.createdAt)),
      db
        .select({
          fromStatus: findingStatusHistory.fromStatus,
          toStatus: findingStatusHistory.toStatus,
          reason: findingStatusHistory.reason,
          createdAt: findingStatusHistory.createdAt,
          actorName: user.name,
          actorSessionId: findingStatusHistory.actorSessionId,
        })
        .from(findingStatusHistory)
        .leftJoin(user, eq(user.id, findingStatusHistory.actorUserId))
        .where(eq(findingStatusHistory.findingId, row.id))
        .orderBy(asc(findingStatusHistory.createdAt), asc(findingStatusHistory.id)),
      db
        .select({
          id: researchArtifacts.id,
          kind: researchArtifacts.kind,
          title: researchArtifacts.title,
          description: researchArtifacts.description,
          contentText: researchArtifacts.contentText,
          externalUrl: researchArtifacts.externalUrl,
          sizeBytes: researchArtifacts.sizeBytes,
        })
        .from(researchArtifacts)
        .where(eq(researchArtifacts.findingId, row.id))
        .orderBy(asc(researchArtifacts.createdAt)),
    ]);

  const base = listItems.find((item) => item.number === number);
  if (!base) return null;

  return {
    ...base,
    body: row.body,
    methodology: row.methodology,
    authorUserId: row.authorUserId,
    evidence: evidenceRows.filter((item) => item.verificationId === null).map(toEvidenceView),
    relatedTo: outgoing,
    relatedFrom: incoming,
    verifications: verificationRows.map((record) => ({
      id: record.id,
      method: record.method,
      outcome: record.outcome,
      reviewerKind: record.reviewerKind,
      comments: record.comments,
      isSimulated: record.isSimulated,
      createdAt: record.createdAt.toISOString(),
      reviewer:
        record.reviewerPublic && !record.reviewerDeletedAt
          ? { username: record.reviewerUsername, name: record.reviewerName }
          : null,
      evidence: evidenceRows
        .filter((item) => item.verificationId === record.id)
        .map(toEvidenceView),
    })),
    history: historyRows.map((entry) => ({
      fromStatus: entry.fromStatus,
      toStatus: entry.toStatus,
      reason: entry.reason,
      createdAt: entry.createdAt.toISOString(),
      // Agent-caused changes are attributed to the process, not a named person.
      actorName: entry.actorSessionId ? null : entry.actorName,
    })),
    artifacts: artifactRows,
  };
}

export type FailedAttemptView = {
  id: string;
  title: string;
  approach: string;
  outcome: string;
  lessons: string | null;
  provider: string | null;
  isSimulated: boolean;
  taskNumber: number | null;
  createdAt: string;
};

export async function listFailedAttempts(
  campaignId: string,
  options: { limit?: number } = {},
  db: Db = getDb(),
): Promise<FailedAttemptView[]> {
  const rows = await db
    .select({
      id: failedAttempts.id,
      title: failedAttempts.title,
      approach: failedAttempts.approach,
      outcome: failedAttempts.outcome,
      lessons: failedAttempts.lessons,
      provider: failedAttempts.provider,
      isSimulated: failedAttempts.isSimulated,
      taskNumber: researchTasks.number,
      createdAt: failedAttempts.createdAt,
    })
    .from(failedAttempts)
    .leftJoin(researchTasks, eq(researchTasks.id, failedAttempts.taskId))
    .where(eq(failedAttempts.campaignId, campaignId))
    .orderBy(desc(failedAttempts.createdAt))
    .limit(Math.min(options.limit ?? 50, 200));
  return rows.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() }));
}

export type SummaryView = { id: string; body: string; isSimulated: boolean; createdAt: string };

export async function getLatestSummary(
  campaignId: string,
  db: Db = getDb(),
): Promise<SummaryView | null> {
  const [row] = await db
    .select({
      id: researchSummaries.id,
      body: researchSummaries.body,
      isSimulated: researchSummaries.isSimulated,
      createdAt: researchSummaries.createdAt,
    })
    .from(researchSummaries)
    .where(and(eq(researchSummaries.campaignId, campaignId), isNull(researchSummaries.taskId)))
    .orderBy(desc(researchSummaries.createdAt))
    .limit(1);
  return row ? { ...row, createdAt: row.createdAt.toISOString() } : null;
}

export async function listResearchSources(campaignId: string, db: Db = getDb()) {
  return db
    .select({ id: sources.id, url: sources.url, title: sources.title, type: sources.type, note: sources.note, isSimulated: sources.isSimulated })
    .from(sources)
    .where(and(eq(sources.campaignId, campaignId), eq(sources.origin, "research")))
    .orderBy(asc(sources.createdAt))
    .limit(200);
}
