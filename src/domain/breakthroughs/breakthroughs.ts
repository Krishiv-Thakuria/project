import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { isModerator, type MaybeActor, requireModerator } from "@/auth/policies";
import { type Db, getDb } from "@/db/client";
import {
  ACKNOWLEDGMENT_ROLES,
  breakthroughFindings,
  breakthroughs,
  campaigns,
  categories,
  contributions,
  contributorAcknowledgments,
  findings,
  moderationActions,
  user,
  verificationRecords,
  type AcknowledgmentRole,
  type BreakthroughStatus,
  type FindingStatus,
} from "@/db/schema";
import { now } from "@/lib/clock";
import { isSimulatorEnabled } from "@/lib/env";
import { conflict, DomainError, invalidTransition, notFound, validationFailed } from "@/lib/errors";
import { slugify, tidyMultiline } from "@/lib/text";
import { recordEvent } from "../activity/events";
import { advanceResearchStatus } from "../campaigns/campaigns";
import { fieldErrorsFrom } from "../campaigns/schemas";
import { notifyCampaignAudience } from "../notifications/notifications";

/**
 * Breakthroughs are the platform's strongest public claim, so they are the
 * most constrained record in the system:
 *
 *   - only a moderator can draft or publish one;
 *   - it must rest on at least one finding that is `verified` at publication;
 *   - credit is derived from the research record rather than typed in, and
 *     each acknowledgment states the kind of contribution it was;
 *   - disputes and retractions are public, permanent and reasoned.
 */

export const BREAKTHROUGH_LIMITS = {
  headline: { min: 12, max: 160 },
  explanation: { min: 80, max: 8000 },
  section: { min: 40, max: 6000 },
} as const;

const section = (label: string) =>
  z
    .string()
    .trim()
    .min(BREAKTHROUGH_LIMITS.section.min, `${label} needs at least ${BREAKTHROUGH_LIMITS.section.min} characters.`)
    .max(BREAKTHROUGH_LIMITS.section.max);

export const breakthroughInputSchema = z.object({
  headline: z
    .string()
    .trim()
    .min(BREAKTHROUGH_LIMITS.headline.min, "Write a headline of at least 12 characters.")
    .max(BREAKTHROUGH_LIMITS.headline.max),
  explanation: z
    .string()
    .trim()
    .min(BREAKTHROUGH_LIMITS.explanation.min, "Explain the discovery in at least a few sentences.")
    .max(BREAKTHROUGH_LIMITS.explanation.max),
  whyItMatters: section("Why it matters"),
  evidenceSummary: section("The evidence summary"),
  verificationMethodology: section("The verification methodology"),
  findingNumbers: z
    .array(z.number().int().positive())
    .min(1, "Link at least one verified finding.")
    .max(20),
  /** Usernames credited for scholarly work that the record cannot derive. */
  scholarlyCredits: z
    .array(z.object({ username: z.string().trim().min(1).max(40), note: z.string().trim().max(300).optional() }))
    .max(20)
    .default([]),
});
export type BreakthroughInput = z.input<typeof breakthroughInputSchema>;

const BREAKTHROUGH_TRANSITIONS: Record<BreakthroughStatus, readonly BreakthroughStatus[]> = {
  draft: ["published"],
  published: ["disputed", "retracted"],
  disputed: ["published", "retracted"],
  retracted: ["published"],
};

export const BREAKTHROUGH_STATUS_LABELS: Record<BreakthroughStatus, string> = {
  draft: "Draft",
  published: "Verified breakthrough",
  disputed: "Disputed",
  retracted: "Retracted",
};

export const ACKNOWLEDGMENT_ROLE_LABELS: Record<AcknowledgmentRole, string> = {
  question_author: "Posed the question",
  finding_author: "Authored a supporting finding",
  independent_verifier: "Independently verified",
  research_resources: "Contributed research time",
  scholarly_contribution: "Scholarly contribution",
};

export const ACKNOWLEDGMENT_ROLE_ORDER: readonly AcknowledgmentRole[] = [
  "finding_author",
  "independent_verifier",
  "scholarly_contribution",
  "question_author",
  "research_resources",
];

type LinkedFinding = {
  id: string;
  number: number;
  status: FindingStatus;
  authorUserId: string;
  isSimulated: boolean;
  removedAt: Date | null;
};

async function loadFindingsByNumber(
  db: Db,
  campaignId: string,
  numbers: readonly number[],
): Promise<LinkedFinding[]> {
  const unique = [...new Set(numbers)];
  const rows = await db
    .select({
      id: findings.id,
      number: findings.number,
      status: findings.status,
      authorUserId: findings.authorUserId,
      isSimulated: findings.isSimulated,
      removedAt: findings.removedAt,
    })
    .from(findings)
    .where(and(eq(findings.campaignId, campaignId), inArray(findings.number, unique)));
  if (rows.length !== unique.length) {
    const found = new Set(rows.map((row) => row.number));
    const missing = unique.filter((number) => !found.has(number));
    throw validationFailed("Some linked findings do not exist in this question.", {
      findingNumbers: [`Not found: ${missing.map((n) => `F-${n}`).join(", ")}`],
    });
  }
  return rows;
}

function assertAllVerified(linked: readonly LinkedFinding[]): void {
  const unverified = linked.filter((finding) => finding.status !== "verified" || finding.removedAt);
  if (unverified.length > 0) {
    throw validationFailed("A breakthrough can only rest on verified findings.", {
      findingNumbers: [
        `Not verified: ${unverified.map((finding) => `F-${finding.number}`).join(", ")}`,
      ],
    });
  }
}

async function uniqueSlug(db: Db, headline: string, excludeId?: string): Promise<string> {
  const base = slugify(headline, 80) || "breakthrough";
  const taken = await db
    .select({ id: breakthroughs.id, slug: breakthroughs.slug })
    .from(breakthroughs)
    .where(sql`${breakthroughs.slug} = ${base} or ${breakthroughs.slug} like ${`${base}-%`}`);
  const others = new Set(taken.filter((row) => row.id !== excludeId).map((row) => row.slug));
  if (!others.has(base)) return base;
  for (let suffix = 2; suffix < 1000; suffix += 1) {
    if (!others.has(`${base}-${suffix}`)) return `${base}-${suffix}`;
  }
  throw conflict("Could not generate a unique address for this breakthrough.");
}

/**
 * Rebuild the credit list from the research record. Only people whose
 * participation is public are named; private contributors stay private.
 */
async function deriveAcknowledgments(
  db: Db,
  breakthroughId: string,
  campaignId: string,
  linked: readonly LinkedFinding[],
  scholarly: readonly { username: string; note?: string | undefined }[],
): Promise<void> {
  const findingIds = linked.map((finding) => finding.id);
  const credits = new Map<string, { userId: string; role: AcknowledgmentRole; note: string | null }>();
  const add = (userId: string, role: AcknowledgmentRole, note: string | null = null) => {
    credits.set(`${userId}:${role}`, { userId, role, note });
  };

  const [campaign] = await db
    .select({ ownerId: campaigns.ownerId })
    .from(campaigns)
    .where(eq(campaigns.id, campaignId));
  if (campaign) add(campaign.ownerId, "question_author");

  // People who have at least one public contribution to this campaign.
  const publicContributors = await db
    .select({
      userId: contributions.userId,
      seconds: sql<number>`coalesce(sum(${contributions.recordedSeconds}), 0)`.mapWith(Number),
    })
    .from(contributions)
    .where(and(eq(contributions.campaignId, campaignId), eq(contributions.isPublic, true)))
    .groupBy(contributions.userId);
  const isPublic = new Set(publicContributors.map((row) => row.userId));
  for (const row of publicContributors) {
    if (row.seconds > 0) add(row.userId, "research_resources");
  }

  for (const finding of linked) {
    if (isPublic.has(finding.authorUserId)) add(finding.authorUserId, "finding_author");
  }

  if (findingIds.length > 0) {
    const reviewers = await db
      .select({
        reviewerUserId: verificationRecords.reviewerUserId,
        reviewerKind: verificationRecords.reviewerKind,
        authorUserId: findings.authorUserId,
      })
      .from(verificationRecords)
      .innerJoin(findings, eq(findings.id, verificationRecords.findingId))
      .where(
        and(
          inArray(verificationRecords.findingId, findingIds),
          eq(verificationRecords.outcome, "corroborates"),
        ),
      );
    for (const row of reviewers) {
      if (row.reviewerUserId === row.authorUserId) continue;
      // Moderators and human reviewers act under their own name; agents only
      // when their owner's contribution is public.
      if (row.reviewerKind !== "agent" || isPublic.has(row.reviewerUserId)) {
        add(row.reviewerUserId, "independent_verifier");
      }
    }
  }

  if (scholarly.length > 0) {
    const names = scholarly.map((entry) => entry.username.toLowerCase().replace(/^@/, ""));
    const people = await db
      .select({ id: user.id, username: user.username })
      .from(user)
      .where(and(inArray(user.username, names), isNull(user.deletedAt)));
    const byName = new Map(people.map((person) => [person.username, person.id]));
    const unknown = names.filter((name) => !byName.has(name));
    if (unknown.length > 0) {
      throw validationFailed("Some credited people could not be found.", {
        scholarlyCredits: [`No account named ${unknown.map((name) => `@${name}`).join(", ")}`],
      });
    }
    scholarly.forEach((entry, index) => {
      add(byName.get(names[index]!)!, "scholarly_contribution", entry.note?.trim() || null);
    });
  }

  await db
    .delete(contributorAcknowledgments)
    .where(eq(contributorAcknowledgments.breakthroughId, breakthroughId));
  const values = [...credits.values()];
  if (values.length > 0) {
    await db.insert(contributorAcknowledgments).values(
      values.map((credit) => ({ breakthroughId, userId: credit.userId, role: credit.role, note: credit.note })),
    );
  }
}

async function writeLinks(db: Db, breakthroughId: string, linked: readonly LinkedFinding[]): Promise<void> {
  await db.delete(breakthroughFindings).where(eq(breakthroughFindings.breakthroughId, breakthroughId));
  await db
    .insert(breakthroughFindings)
    .values(linked.map((finding) => ({ breakthroughId, findingId: finding.id })));
}

function parseInput(input: unknown) {
  const parsed = breakthroughInputSchema.safeParse(input);
  if (!parsed.success) {
    throw validationFailed("Please fix the highlighted fields.", fieldErrorsFrom(parsed.error));
  }
  return parsed.data;
}

/** Create or update a draft. Drafts are visible to moderators only. */
export async function saveBreakthroughDraft(
  maybeActor: MaybeActor,
  campaignId: string,
  input: unknown,
  breakthroughId?: string,
  db: Db = getDb(),
): Promise<{ id: string; slug: string }> {
  const actor = requireModerator(maybeActor);
  const data = parseInput(input);

  return db.transaction(async (tx) => {
    const [campaign] = await tx
      .select({ id: campaigns.id, status: campaigns.status })
      .from(campaigns)
      .where(eq(campaigns.id, campaignId));
    if (!campaign || campaign.status === "draft" || campaign.status === "removed") {
      throw notFound("Question");
    }
    const linked = await loadFindingsByNumber(tx, campaignId, data.findingNumbers);
    assertAllVerified(linked);

    const values = {
      headline: data.headline,
      explanation: tidyMultiline(data.explanation),
      whyItMatters: tidyMultiline(data.whyItMatters),
      evidenceSummary: tidyMultiline(data.evidenceSummary),
      verificationMethodology: tidyMultiline(data.verificationMethodology),
      // Simulated research can only ever produce a simulated breakthrough.
      isSimulated: linked.some((finding) => finding.isSimulated),
      updatedAt: now(),
    };

    let id = breakthroughId;
    let slug: string;
    if (id) {
      const [existing] = await tx.select().from(breakthroughs).where(eq(breakthroughs.id, id)).for("update");
      if (!existing || existing.campaignId !== campaignId) throw notFound("Breakthrough");
      if (existing.status !== "draft") {
        throw conflict("This breakthrough is already published. Use the update action instead.");
      }
      slug = await uniqueSlug(tx, data.headline, id);
      await tx.update(breakthroughs).set({ ...values, slug }).where(eq(breakthroughs.id, id));
    } else {
      slug = await uniqueSlug(tx, data.headline);
      const [created] = await tx
        .insert(breakthroughs)
        .values({ ...values, slug, campaignId, createdByUserId: actor.userId, createdAt: now() })
        .returning({ id: breakthroughs.id });
      id = created!.id;
    }

    await writeLinks(tx, id, linked);
    await deriveAcknowledgments(tx, id, campaignId, linked, data.scholarlyCredits);
    return { id, slug };
  });
}

/** Publish a draft. Every linked finding must still be verified. */
export async function publishBreakthrough(
  maybeActor: MaybeActor,
  breakthroughId: string,
  db: Db = getDb(),
): Promise<{ slug: string }> {
  const actor = requireModerator(maybeActor);
  return db.transaction(async (tx) => {
    const [row] = await tx.select().from(breakthroughs).where(eq(breakthroughs.id, breakthroughId)).for("update");
    if (!row) throw notFound("Breakthrough");
    if (row.status !== "draft") throw invalidTransition("breakthrough", row.status, "published");

    const linked = await tx
      .select({
        id: findings.id,
        number: findings.number,
        status: findings.status,
        authorUserId: findings.authorUserId,
        isSimulated: findings.isSimulated,
        removedAt: findings.removedAt,
      })
      .from(breakthroughFindings)
      .innerJoin(findings, eq(findings.id, breakthroughFindings.findingId))
      .where(eq(breakthroughFindings.breakthroughId, breakthroughId));
    if (linked.length === 0) {
      throw validationFailed("Link at least one verified finding before publishing.");
    }
    assertAllVerified(linked);

    const at = now();
    const isSimulated = linked.some((finding) => finding.isSimulated);
    // Demonstration research can be published in development, where it is
    // labelled as such. It must never become a public breakthrough for real.
    if (isSimulated && !isSimulatorEnabled()) {
      throw new DomainError(
        "simulator_disabled",
        "A breakthrough cannot be published from demonstration data.",
        403,
      );
    }
    await tx
      .update(breakthroughs)
      .set({ status: "published", publishedAt: at, publishedByUserId: actor.userId, isSimulated, updatedAt: at })
      .where(eq(breakthroughs.id, breakthroughId));
    await advanceResearchStatus(tx, row.campaignId, "breakthrough");

    await recordEvent(tx, {
      campaignId: row.campaignId,
      type: "breakthrough_published",
      summary: `Breakthrough published: ${row.headline}`,
      subjectType: "breakthrough",
      subjectId: row.id,
      actorUserId: actor.userId,
      data: { slug: row.slug, headline: row.headline },
      isSimulated,
    });
    await tx.insert(moderationActions).values({
      moderatorId: actor.userId,
      action: "publish_breakthrough",
      subjectType: "breakthrough",
      subjectId: row.id,
      campaignId: row.campaignId,
      reason: `Published on the basis of ${linked.map((finding) => `F-${finding.number}`).join(", ")}`,
      metadata: { findings: linked.map((finding) => finding.number) },
    });

    // Followers, everyone who contributed, and everyone credited.
    const contributors = await tx
      .selectDistinct({ userId: contributions.userId })
      .from(contributions)
      .where(
        and(eq(contributions.campaignId, row.campaignId), sql`${contributions.firstConnectedAt} is not null`),
      );
    const credited = await tx
      .select({ userId: contributorAcknowledgments.userId })
      .from(contributorAcknowledgments)
      .where(eq(contributorAcknowledgments.breakthroughId, row.id));
    await notifyCampaignAudience(
      tx,
      row.campaignId,
      {
        type: "breakthrough",
        title: "A question you follow reached a verified breakthrough",
        body: row.headline,
        url: `/breakthroughs/${row.slug}`,
      },
      {
        excludeUserId: actor.userId,
        alsoNotify: [...contributors, ...credited].map((entry) => entry.userId),
      },
    );
    return { slug: row.slug };
  });
}

/** Correct the text or supporting findings of a published breakthrough. */
export async function updateBreakthrough(
  maybeActor: MaybeActor,
  breakthroughId: string,
  input: unknown,
  reason: string,
  db: Db = getDb(),
): Promise<{ slug: string }> {
  const actor = requireModerator(maybeActor);
  const data = parseInput(input);
  const note = reason.trim();
  if (note.length < 10) {
    throw validationFailed("Say what changed and why.", { reason: ["Give a reason of at least 10 characters."] });
  }

  return db.transaction(async (tx) => {
    const [row] = await tx.select().from(breakthroughs).where(eq(breakthroughs.id, breakthroughId)).for("update");
    if (!row) throw notFound("Breakthrough");
    if (row.status === "draft") throw conflict("Save the draft instead; it is not published yet.");

    const linked = await loadFindingsByNumber(tx, row.campaignId, data.findingNumbers);
    // A disputed or retracted breakthrough may be annotated while its findings
    // are in question; a published one must keep resting on verified findings.
    if (row.status === "published") assertAllVerified(linked);

    await tx
      .update(breakthroughs)
      .set({
        headline: data.headline,
        explanation: tidyMultiline(data.explanation),
        whyItMatters: tidyMultiline(data.whyItMatters),
        evidenceSummary: tidyMultiline(data.evidenceSummary),
        verificationMethodology: tidyMultiline(data.verificationMethodology),
        isSimulated: linked.some((finding) => finding.isSimulated),
        updatedAt: now(),
      })
      .where(eq(breakthroughs.id, breakthroughId));
    await writeLinks(tx, breakthroughId, linked);
    await deriveAcknowledgments(tx, breakthroughId, row.campaignId, linked, data.scholarlyCredits);

    await tx.insert(moderationActions).values({
      moderatorId: actor.userId,
      action: "update_breakthrough",
      subjectType: "breakthrough",
      subjectId: row.id,
      campaignId: row.campaignId,
      reason: note,
      metadata: { previousHeadline: row.headline },
    });
    await recordEvent(tx, {
      campaignId: row.campaignId,
      type: "breakthrough_updated",
      summary: `The breakthrough "${data.headline}" was updated`,
      subjectType: "breakthrough",
      subjectId: row.id,
      actorUserId: actor.userId,
      data: { slug: row.slug },
      isSimulated: row.isSimulated,
    });
    return { slug: row.slug };
  });
}

const STATUS_ACTION = {
  disputed: "dispute_breakthrough",
  retracted: "retract_breakthrough",
  published: "restore_breakthrough",
} as const;

/** Dispute, retract or restore a published breakthrough. Always public, always reasoned. */
export async function setBreakthroughStatus(
  maybeActor: MaybeActor,
  breakthroughId: string,
  to: "disputed" | "retracted" | "published",
  reason: string,
  db: Db = getDb(),
): Promise<{ slug: string; status: BreakthroughStatus }> {
  const actor = requireModerator(maybeActor);
  const note = reason.trim();
  if (note.length < 20) {
    throw validationFailed("Explain the decision.", { reason: ["Give a reason of at least a sentence."] });
  }

  return db.transaction(async (tx) => {
    const [row] = await tx.select().from(breakthroughs).where(eq(breakthroughs.id, breakthroughId)).for("update");
    if (!row) throw notFound("Breakthrough");
    if (row.status === "draft" || !BREAKTHROUGH_TRANSITIONS[row.status].includes(to)) {
      throw invalidTransition("breakthrough", row.status, to);
    }

    if (to === "published") {
      const linked = await tx
        .select({
          id: findings.id,
          number: findings.number,
          status: findings.status,
          authorUserId: findings.authorUserId,
          isSimulated: findings.isSimulated,
          removedAt: findings.removedAt,
        })
        .from(breakthroughFindings)
        .innerJoin(findings, eq(findings.id, breakthroughFindings.findingId))
        .where(eq(breakthroughFindings.breakthroughId, breakthroughId));
      assertAllVerified(linked);
    }

    await tx
      .update(breakthroughs)
      .set({ status: to, statusNote: to === "published" ? null : note, updatedAt: now() })
      .where(eq(breakthroughs.id, breakthroughId));
    await tx.insert(moderationActions).values({
      moderatorId: actor.userId,
      action: STATUS_ACTION[to],
      subjectType: "breakthrough",
      subjectId: row.id,
      campaignId: row.campaignId,
      reason: note,
      metadata: { from: row.status, to },
    });
    const summaries = {
      disputed: `The breakthrough "${row.headline}" is now disputed`,
      retracted: `The breakthrough "${row.headline}" was retracted`,
      published: `The breakthrough "${row.headline}" was reinstated after review`,
    };
    await recordEvent(tx, {
      campaignId: row.campaignId,
      type: "breakthrough_updated",
      summary: summaries[to],
      subjectType: "breakthrough",
      subjectId: row.id,
      actorUserId: actor.userId,
      data: { slug: row.slug, from: row.status, to },
      isSimulated: row.isSimulated,
    });
    await notifyCampaignAudience(
      tx,
      row.campaignId,
      {
        type: "breakthrough",
        title: summaries[to],
        body: note,
        url: `/breakthroughs/${row.slug}`,
      },
      { excludeUserId: actor.userId },
    );
    return { slug: row.slug, status: to };
  });
}

/** Delete an unpublished draft. Published breakthroughs are never deleted. */
export async function deleteBreakthroughDraft(
  maybeActor: MaybeActor,
  breakthroughId: string,
  db: Db = getDb(),
): Promise<void> {
  requireModerator(maybeActor);
  const deleted = await db
    .delete(breakthroughs)
    .where(and(eq(breakthroughs.id, breakthroughId), eq(breakthroughs.status, "draft")))
    .returning({ id: breakthroughs.id });
  if (deleted.length === 0) throw notFound("Draft");
}

// ---------------------------------------------------------------------------
// Reads
// ---------------------------------------------------------------------------

export type BreakthroughListItem = {
  id: string;
  slug: string;
  headline: string;
  explanation: string;
  status: BreakthroughStatus;
  statusNote: string | null;
  isSimulated: boolean;
  publishedAt: string | null;
  updatedAt: string;
  campaign: { number: number; slug: string; title: string; categoryName: string; categorySlug: string };
  findingCount: number;
  contributorCount: number;
};

export const PUBLIC_BREAKTHROUGH_STATUSES: readonly BreakthroughStatus[] = ["published", "disputed", "retracted"];

export async function listBreakthroughs(
  options: {
    campaignId?: string;
    includeDrafts?: boolean;
    limit?: number;
    offset?: number;
  } = {},
  db: Db = getDb(),
): Promise<BreakthroughListItem[]> {
  const statuses = options.includeDrafts
    ? (["draft", ...PUBLIC_BREAKTHROUGH_STATUSES] as BreakthroughStatus[])
    : [...PUBLIC_BREAKTHROUGH_STATUSES];
  const rows = await db
    .select({
      id: breakthroughs.id,
      slug: breakthroughs.slug,
      headline: breakthroughs.headline,
      explanation: breakthroughs.explanation,
      status: breakthroughs.status,
      statusNote: breakthroughs.statusNote,
      isSimulated: breakthroughs.isSimulated,
      publishedAt: breakthroughs.publishedAt,
      updatedAt: breakthroughs.updatedAt,
      campaignNumber: campaigns.number,
      campaignSlug: campaigns.slug,
      campaignTitle: campaigns.title,
      categoryName: categories.name,
      categorySlug: categories.slug,
      findingCount: sql<number>`(
        select count(*) from breakthrough_findings bf where bf.breakthrough_id = ${breakthroughs.id})`.mapWith(Number),
      contributorCount: sql<number>`(
        select count(distinct a.user_id) from contributor_acknowledgments a
        where a.breakthrough_id = ${breakthroughs.id})`.mapWith(Number),
    })
    .from(breakthroughs)
    .innerJoin(campaigns, eq(campaigns.id, breakthroughs.campaignId))
    .innerJoin(categories, eq(categories.id, campaigns.categoryId))
    .where(
      and(
        inArray(breakthroughs.status, statuses),
        inArray(campaigns.status, ["published", "archived"]),
        options.campaignId ? eq(breakthroughs.campaignId, options.campaignId) : undefined,
      ),
    )
    .orderBy(sql`${breakthroughs.publishedAt} desc nulls first`, desc(breakthroughs.createdAt))
    .limit(Math.min(options.limit ?? 30, 100))
    .offset(options.offset ?? 0);

  return rows.map((row) => ({
    id: row.id,
    slug: row.slug,
    headline: row.headline,
    explanation: row.explanation,
    status: row.status,
    statusNote: row.statusNote,
    isSimulated: row.isSimulated,
    publishedAt: row.publishedAt?.toISOString() ?? null,
    updatedAt: row.updatedAt.toISOString(),
    campaign: {
      number: row.campaignNumber!,
      slug: row.campaignSlug!,
      title: row.campaignTitle,
      categoryName: row.categoryName,
      categorySlug: row.categorySlug,
    },
    findingCount: row.findingCount,
    contributorCount: row.contributorCount,
  }));
}

export type Acknowledgment = {
  role: AcknowledgmentRole;
  username: string | null;
  name: string;
  isDemo: boolean;
  note: string | null;
};

export type BreakthroughHistoryEntry = {
  action: string;
  reason: string;
  at: string;
  moderator: string;
};

export type BreakthroughDetail = BreakthroughListItem & {
  whyItMatters: string;
  evidenceSummary: string;
  verificationMethodology: string;
  campaignId: string;
  findings: {
    number: number;
    title: string;
    summary: string;
    status: FindingStatus;
    isSimulated: boolean;
  }[];
  acknowledgments: Acknowledgment[];
  scholarlyCredits: { username: string; note: string | null }[];
  history: BreakthroughHistoryEntry[];
};

/** A breakthrough by slug. Drafts are returned to moderators only. */
export async function getBreakthrough(
  slug: string,
  viewer: MaybeActor,
  db: Db = getDb(),
): Promise<BreakthroughDetail | null> {
  const [row] = await db
    .select({
      breakthrough: breakthroughs,
      campaignNumber: campaigns.number,
      campaignSlug: campaigns.slug,
      campaignTitle: campaigns.title,
      campaignStatus: campaigns.status,
      categoryName: categories.name,
      categorySlug: categories.slug,
    })
    .from(breakthroughs)
    .innerJoin(campaigns, eq(campaigns.id, breakthroughs.campaignId))
    .innerJoin(categories, eq(categories.id, campaigns.categoryId))
    .where(eq(breakthroughs.slug, slug));
  if (!row) return null;
  const moderator = isModerator(viewer);
  if (row.breakthrough.status === "draft" && !moderator) return null;
  if (!["published", "archived"].includes(row.campaignStatus) && !moderator) return null;

  const [linked, credits, history] = await Promise.all([
    db
      .select({
        number: findings.number,
        title: findings.title,
        summary: findings.summary,
        status: findings.status,
        isSimulated: findings.isSimulated,
      })
      .from(breakthroughFindings)
      .innerJoin(findings, eq(findings.id, breakthroughFindings.findingId))
      .where(eq(breakthroughFindings.breakthroughId, row.breakthrough.id))
      .orderBy(findings.number),
    db
      .select({
        role: contributorAcknowledgments.role,
        note: contributorAcknowledgments.note,
        username: user.username,
        name: user.name,
        isDemo: user.isDemo,
        deletedAt: user.deletedAt,
      })
      .from(contributorAcknowledgments)
      .innerJoin(user, eq(user.id, contributorAcknowledgments.userId))
      .where(eq(contributorAcknowledgments.breakthroughId, row.breakthrough.id))
      .orderBy(user.name),
    db
      .select({
        action: moderationActions.action,
        reason: moderationActions.reason,
        createdAt: moderationActions.createdAt,
        moderator: user.name,
      })
      .from(moderationActions)
      .innerJoin(user, eq(user.id, moderationActions.moderatorId))
      .where(
        and(eq(moderationActions.subjectType, "breakthrough"), eq(moderationActions.subjectId, row.breakthrough.id)),
      )
      .orderBy(moderationActions.createdAt),
  ]);

  const b = row.breakthrough;
  const acknowledgments = credits
    .filter((credit) => !credit.deletedAt)
    .map((credit) => ({
      role: credit.role,
      username: credit.username,
      name: credit.name,
      isDemo: credit.isDemo,
      note: credit.note,
    }));
  return {
    id: b.id,
    slug: b.slug,
    headline: b.headline,
    explanation: b.explanation,
    whyItMatters: b.whyItMatters,
    evidenceSummary: b.evidenceSummary,
    verificationMethodology: b.verificationMethodology,
    status: b.status,
    statusNote: b.statusNote,
    isSimulated: b.isSimulated,
    publishedAt: b.publishedAt?.toISOString() ?? null,
    updatedAt: b.updatedAt.toISOString(),
    campaignId: b.campaignId,
    campaign: {
      number: row.campaignNumber!,
      slug: row.campaignSlug!,
      title: row.campaignTitle,
      categoryName: row.categoryName,
      categorySlug: row.categorySlug,
    },
    findingCount: linked.length,
    contributorCount: new Set(acknowledgments.map((credit) => credit.username ?? credit.name)).size,
    findings: linked,
    acknowledgments,
    scholarlyCredits: acknowledgments
      .filter((credit) => credit.role === "scholarly_contribution" && credit.username)
      .map((credit) => ({ username: credit.username!, note: credit.note })),
    history: history.map((entry) => ({
      action: entry.action,
      reason: entry.reason,
      at: entry.createdAt.toISOString(),
      moderator: entry.moderator,
    })),
  };
}

export async function getBreakthroughById(
  id: string,
  viewer: MaybeActor,
  db: Db = getDb(),
): Promise<BreakthroughDetail | null> {
  const [row] = await db.select({ slug: breakthroughs.slug }).from(breakthroughs).where(eq(breakthroughs.id, id));
  return row ? getBreakthrough(row.slug, viewer, db) : null;
}

/** Verified findings that could support a breakthrough, for the moderator editor. */
export async function listVerifiedFindings(campaignId: string, db: Db = getDb()) {
  return db
    .select({ number: findings.number, title: findings.title, isSimulated: findings.isSimulated })
    .from(findings)
    .where(and(eq(findings.campaignId, campaignId), eq(findings.status, "verified"), isNull(findings.removedAt)))
    .orderBy(findings.number);
}

export { ACKNOWLEDGMENT_ROLES };
