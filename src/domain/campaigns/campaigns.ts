import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import {
  type Actor,
  assert,
  canEditCampaign,
  canViewCampaign,
  type MaybeActor,
  requireActor,
} from "@/auth/policies";
import { type Db, getDb } from "@/db/client";
import {
  agentSessions,
  campaignFollowers,
  campaignRevisions,
  campaigns,
  campaignVotes,
  categories,
  contributions,
  sources,
  user,
  type CampaignStatus,
  type ResearchStatus,
  type VerificationMethod,
} from "@/db/schema";
import { addSeconds, now } from "@/lib/clock";
import { notFound, validationFailed } from "@/lib/errors";
import { slugify, tidyMultiline } from "@/lib/text";
import { recordEvent } from "../activity/events";
import { SESSION_LIVE_WINDOW_SECONDS } from "../research/config";
import {
  campaignDraftSchema,
  type CampaignDraftInput,
  type CampaignInput,
  campaignInputSchema,
  fieldErrorsFrom,
} from "./schemas";

export type CampaignRow = typeof campaigns.$inferSelect;

export type CampaignSource = { id: string; url: string; title: string };

export type CampaignDetail = {
  id: string;
  number: number;
  slug: string;
  title: string;
  description: string;
  whyItMatters: string | null;
  knownSoFar: string | null;
  previousAttempts: string | null;
  suggestedApproaches: string | null;
  successCriteria: string | null;
  goalResearchMinutes: number | null;
  status: CampaignStatus;
  researchStatus: ResearchStatus;
  isDemo: boolean;
  ownerId: string;
  owner: { username: string | null; name: string; isDemo: boolean };
  category: {
    slug: string;
    name: string;
    acceptedMethods: VerificationMethod[];
    minIndependentCorroborations: number;
    verificationGuidance: string;
  };
  stats: {
    upvotes: number;
    followers: number;
    contributors: number;
    /** People who committed an agent but have not connected one yet. */
    pledged: number;
    /** Sessions heard from within the live window. */
    activeAgents: number;
    findings: number;
    verifiedFindings: number;
    completedTasks: number;
    recordedSeconds: number;
    /** True when some of this research came from the development simulator. */
    includesSimulated: boolean;
  };
  sources: CampaignSource[];
  publishedAt: string;
  editedAt: string | null;
  lastActivityAt: string | null;
  viewer: { hasVoted: boolean; isFollowing: boolean; isOwner: boolean; canEdit: boolean };
};

// ---------------------------------------------------------------------------
// Reading
// ---------------------------------------------------------------------------

export async function listCategories(db: Db = getDb()) {
  return db.select().from(categories).orderBy(asc(categories.sortOrder));
}

export async function getCategoryBySlug(slug: string, db: Db = getDb()) {
  const [row] = await db.select().from(categories).where(eq(categories.slug, slug));
  return row ?? null;
}

/** Row lookup by public number. Callers must still apply `canViewCampaign`. */
export async function findCampaignByNumber(
  number: number,
  db: Db = getDb(),
): Promise<CampaignRow | null> {
  if (!Number.isSafeInteger(number) || number < 1) return null;
  const [row] = await db.select().from(campaigns).where(eq(campaigns.number, number));
  return row ?? null;
}

export async function findCampaignById(id: string, db: Db = getDb()): Promise<CampaignRow | null> {
  const [row] = await db.select().from(campaigns).where(eq(campaigns.id, id));
  return row ?? null;
}

/**
 * Load a campaign for display, enforcing visibility. Returns null both when
 * it does not exist and when the viewer may not see it, so existence of
 * hidden campaigns is not disclosed.
 */
export async function getCampaignDetail(
  number: number,
  viewer: MaybeActor,
  db: Db = getDb(),
): Promise<CampaignDetail | null> {
  const row = await findCampaignByNumber(number, db);
  if (!row || row.status === "draft" || row.number === null || row.slug === null) return null;
  if (!canViewCampaign(viewer, row)) return null;

  const liveSince = addSeconds(now(), -SESSION_LIVE_WINDOW_SECONDS);
  const [owner, category, ownerSources, live, pledged, voted, following, simulated] = await Promise.all([
    db
      .select({ username: user.username, name: user.name, isDemo: user.isDemo, deletedAt: user.deletedAt })
      .from(user)
      .where(eq(user.id, row.ownerId))
      .then((rows) => rows[0]),
    db
      .select()
      .from(categories)
      .where(eq(categories.id, row.categoryId!))
      .then((rows) => rows[0]),
    db
      .select({ id: sources.id, url: sources.url, title: sources.title })
      .from(sources)
      .where(and(eq(sources.campaignId, row.id), eq(sources.origin, "owner")))
      .orderBy(asc(sources.createdAt), asc(sources.id)),
    db
      .select({ value: sql<number>`count(*)`.mapWith(Number) })
      .from(agentSessions)
      .where(
        and(
          eq(agentSessions.campaignId, row.id),
          eq(agentSessions.status, "active"),
          sql`${agentSessions.lastHeartbeatAt} > ${liveSince.toISOString()}::timestamptz`,
        ),
      )
      .then((rows) => rows[0]?.value ?? 0),
    db
      .select({ value: sql<number>`count(distinct ${contributions.userId})`.mapWith(Number) })
      .from(contributions)
      .where(
        and(
          eq(contributions.campaignId, row.id),
          inArray(contributions.status, ["pending_connection", "queued"]),
          sql`${contributions.firstConnectedAt} IS NULL`,
        ),
      )
      .then((rows) => rows[0]?.value ?? 0),
    viewer
      ? db
          .select({ userId: campaignVotes.userId })
          .from(campaignVotes)
          .where(and(eq(campaignVotes.campaignId, row.id), eq(campaignVotes.userId, viewer.userId)))
          .then((rows) => rows.length > 0)
      : false,
    viewer
      ? db
          .select({ userId: campaignFollowers.userId })
          .from(campaignFollowers)
          .where(
            and(eq(campaignFollowers.campaignId, row.id), eq(campaignFollowers.userId, viewer.userId)),
          )
          .then((rows) => rows.length > 0)
      : false,
    db
      .select({ id: contributions.id })
      .from(contributions)
      .where(and(eq(contributions.campaignId, row.id), eq(contributions.isSimulated, true)))
      .limit(1)
      .then((rows) => rows.length > 0),
  ]);

  return {
    id: row.id,
    number: row.number,
    slug: row.slug,
    title: row.title,
    description: row.description,
    whyItMatters: row.whyItMatters,
    knownSoFar: row.knownSoFar,
    previousAttempts: row.previousAttempts,
    suggestedApproaches: row.suggestedApproaches,
    successCriteria: row.successCriteria,
    goalResearchMinutes: row.goalResearchMinutes,
    status: row.status,
    researchStatus: row.researchStatus,
    isDemo: row.isDemo,
    ownerId: row.ownerId,
    owner: owner?.deletedAt
      ? { username: null, name: "Deleted account", isDemo: false }
      : { username: owner?.username ?? null, name: owner?.name ?? "Unknown", isDemo: owner?.isDemo ?? false },
    category: {
      slug: category!.slug,
      name: category!.name,
      acceptedMethods: category!.acceptedMethods,
      minIndependentCorroborations: category!.minIndependentCorroborations,
      verificationGuidance: category!.verificationGuidance,
    },
    stats: {
      upvotes: row.upvoteCount,
      followers: row.followerCount,
      contributors: row.contributorCount,
      pledged,
      activeAgents: live,
      findings: row.findingCount,
      verifiedFindings: row.verifiedFindingCount,
      completedTasks: row.completedTaskCount,
      recordedSeconds: row.recordedSeconds,
      includesSimulated: simulated,
    },
    sources: ownerSources,
    publishedAt: (row.publishedAt ?? row.createdAt).toISOString(),
    editedAt: row.editedAt?.toISOString() ?? null,
    lastActivityAt: row.lastActivityAt?.toISOString() ?? null,
    viewer: {
      hasVoted: voted,
      isFollowing: following,
      isOwner: !!viewer && viewer.userId === row.ownerId,
      canEdit: canEditCampaign(viewer, row),
    },
  };
}

// ---------------------------------------------------------------------------
// Drafts
// ---------------------------------------------------------------------------

export type DraftView = CampaignDraftInput & { id: string; updatedAt: string };

function toDraftView(row: CampaignRow, categorySlug: string): DraftView {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    categorySlug,
    whyItMatters: row.whyItMatters ?? "",
    knownSoFar: row.knownSoFar ?? "",
    previousAttempts: row.previousAttempts ?? "",
    suggestedApproaches: row.suggestedApproaches ?? "",
    successCriteria: row.successCriteria ?? "",
    sources: row.draftSources,
    goalResearchHours: row.goalResearchMinutes ? Math.round(row.goalResearchMinutes / 60) : null,
    updatedAt: row.updatedAt.toISOString(),
  };
}

async function resolveCategoryId(slug: string, db: Db): Promise<string | null> {
  if (!slug) return null;
  const category = await getCategoryBySlug(slug, db);
  return category?.id ?? null;
}

/** Create or update the actor's own draft. Incomplete content is allowed. */
export async function saveDraft(
  actor: Actor,
  input: unknown,
  draftId?: string | null,
  db: Db = getDb(),
): Promise<DraftView> {
  const parsed = campaignDraftSchema.safeParse(input);
  if (!parsed.success) {
    throw validationFailed("The draft could not be saved.", fieldErrorsFrom(parsed.error));
  }
  const data = parsed.data;
  const categoryId = await resolveCategoryId(data.categorySlug, db);
  const values = {
    title: data.title,
    description: tidyMultiline(data.description),
    categoryId,
    whyItMatters: data.whyItMatters || null,
    knownSoFar: data.knownSoFar || null,
    previousAttempts: data.previousAttempts || null,
    suggestedApproaches: data.suggestedApproaches || null,
    successCriteria: data.successCriteria || null,
    draftSources: data.sources,
    goalResearchMinutes: data.goalResearchHours ? data.goalResearchHours * 60 : null,
  };

  if (draftId) {
    const [updated] = await db
      .update(campaigns)
      .set(values)
      .where(
        and(
          eq(campaigns.id, draftId),
          eq(campaigns.ownerId, actor.userId),
          eq(campaigns.status, "draft"),
        ),
      )
      .returning();
    if (!updated) throw notFound("Draft");
    return toDraftView(updated, categoryId ? data.categorySlug : "");
  }

  const [created] = await db
    .insert(campaigns)
    .values({ ...values, ownerId: actor.userId, status: "draft" })
    .returning();
  return toDraftView(created!, categoryId ? data.categorySlug : "");
}

export async function getDraft(
  actor: Actor,
  draftId: string,
  db: Db = getDb(),
): Promise<DraftView | null> {
  const [row] = await db
    .select({ campaign: campaigns, categorySlug: categories.slug })
    .from(campaigns)
    .leftJoin(categories, eq(categories.id, campaigns.categoryId))
    .where(
      and(
        eq(campaigns.id, draftId),
        eq(campaigns.ownerId, actor.userId),
        eq(campaigns.status, "draft"),
      ),
    );
  return row ? toDraftView(row.campaign, row.categorySlug ?? "") : null;
}

export async function listDrafts(actor: Actor, db: Db = getDb()) {
  return db
    .select({ id: campaigns.id, title: campaigns.title, updatedAt: campaigns.updatedAt })
    .from(campaigns)
    .where(and(eq(campaigns.ownerId, actor.userId), eq(campaigns.status, "draft")))
    .orderBy(desc(campaigns.updatedAt))
    .limit(20);
}

/** Drafts have no research attached, so they are the one thing truly deleted. */
export async function deleteDraft(actor: Actor, draftId: string, db: Db = getDb()): Promise<void> {
  const deleted = await db
    .delete(campaigns)
    .where(
      and(
        eq(campaigns.id, draftId),
        eq(campaigns.ownerId, actor.userId),
        eq(campaigns.status, "draft"),
      ),
    )
    .returning({ id: campaigns.id });
  if (deleted.length === 0) throw notFound("Draft");
}

// ---------------------------------------------------------------------------
// Publishing and editing
// ---------------------------------------------------------------------------

function parseCampaignInput(input: unknown): CampaignInput {
  const parsed = campaignInputSchema.safeParse(input);
  if (!parsed.success) {
    throw validationFailed("Please fix the highlighted fields.", fieldErrorsFrom(parsed.error));
  }
  return parsed.data;
}

function contentValues(data: CampaignInput, categoryId: string) {
  return {
    title: data.title.replace(/\s+/g, " "),
    description: tidyMultiline(data.description),
    categoryId,
    whyItMatters: data.whyItMatters ? tidyMultiline(data.whyItMatters) : null,
    knownSoFar: data.knownSoFar ? tidyMultiline(data.knownSoFar) : null,
    previousAttempts: data.previousAttempts ? tidyMultiline(data.previousAttempts) : null,
    suggestedApproaches: data.suggestedApproaches ? tidyMultiline(data.suggestedApproaches) : null,
    successCriteria: data.successCriteria ? tidyMultiline(data.successCriteria) : null,
    goalResearchMinutes: data.goalResearchHours ? data.goalResearchHours * 60 : null,
  };
}

async function replaceOwnerSources(
  db: Db,
  campaignId: string,
  userId: string,
  links: CampaignInput["sources"],
) {
  await db
    .delete(sources)
    .where(and(eq(sources.campaignId, campaignId), eq(sources.origin, "owner")));
  const unique = new Map<string, string>();
  for (const link of links) if (!unique.has(link.url)) unique.set(link.url, link.title);
  if (unique.size === 0) return;
  const base = now().getTime();
  await db
    .insert(sources)
    .values(
      [...unique.entries()].map(([url, title], index) => ({
        campaignId,
        url,
        title: title || url,
        origin: "owner" as const,
        addedByUserId: userId,
        // Distinct timestamps keep the links in the order they were entered.
        createdAt: new Date(base + index),
      })),
    )
    .onConflictDoNothing();
}

export type PublishOptions = {
  /** Publish an existing draft instead of creating a new row. */
  draftId?: string | null;
  /** Seeding only: backdate the publication time. */
  publishedAt?: Date;
};

/**
 * Publish a question. Assigns its public number, makes it visible, and gives
 * the author the customary first upvote and follow.
 */
export async function publishCampaign(
  maybeActor: MaybeActor,
  input: unknown,
  options: PublishOptions = {},
  db: Db = getDb(),
): Promise<{ id: string; number: number; slug: string }> {
  const actor = requireActor(maybeActor);
  const data = parseCampaignInput(input);

  return db.transaction(async (tx) => {
    const category = await getCategoryBySlug(data.categorySlug, tx);
    if (!category) {
      throw validationFailed("Please fix the highlighted fields.", {
        categorySlug: ["Choose a category."],
      });
    }
    const [author] = await tx
      .select({ isDemo: user.isDemo })
      .from(user)
      .where(eq(user.id, actor.userId));
    if (!author) throw notFound("Account");

    const publishedAt = options.publishedAt ?? now();
    const [{ number } = { number: 0 }] = await tx.execute<{ number: number }>(
      sql`select nextval('campaign_number_seq')::int as number`,
    ).then((result) => result.rows);
    const values = {
      ...contentValues(data, category.id),
      number,
      slug: slugify(data.title),
      status: "published" as const,
      isDemo: author.isDemo,
      draftSources: [],
      publishedAt,
      lastActivityAt: publishedAt,
      upvoteCount: 1,
      followerCount: 1,
    };

    let campaignId: string;
    if (options.draftId) {
      const [updated] = await tx
        .update(campaigns)
        .set(values)
        .where(
          and(
            eq(campaigns.id, options.draftId),
            eq(campaigns.ownerId, actor.userId),
            eq(campaigns.status, "draft"),
          ),
        )
        .returning({ id: campaigns.id });
      if (!updated) throw notFound("Draft");
      campaignId = updated.id;
    } else {
      const [created] = await tx
        .insert(campaigns)
        .values({ ...values, ownerId: actor.userId, createdAt: publishedAt })
        .returning({ id: campaigns.id });
      campaignId = created!.id;
    }

    await replaceOwnerSources(tx, campaignId, actor.userId, data.sources);
    await tx
      .insert(campaignVotes)
      .values({ campaignId, userId: actor.userId, createdAt: publishedAt });
    await tx
      .insert(campaignFollowers)
      .values({ campaignId, userId: actor.userId, createdAt: publishedAt });

    await recordEvent(tx, {
      campaignId,
      type: "campaign_published",
      summary: "posed this question",
      subjectType: "campaign",
      subjectId: campaignId,
      actorUserId: actor.userId,
      isSimulated: false,
    });
    if (options.publishedAt) {
      // recordEvent stamps "now"; keep seeded history consistent.
      await tx
        .update(campaigns)
        .set({ lastActivityAt: publishedAt })
        .where(eq(campaigns.id, campaignId));
    }

    return { id: campaignId, number, slug: values.slug };
  });
}

/** Edit a question. The previous text is kept as a revision for the audit trail. */
export async function updateCampaign(
  maybeActor: MaybeActor,
  campaignId: string,
  input: unknown,
  db: Db = getDb(),
): Promise<{ number: number; slug: string }> {
  const actor = requireActor(maybeActor);
  const data = parseCampaignInput(input);

  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(campaigns)
      .where(eq(campaigns.id, campaignId))
      .for("update");
    if (!existing || existing.status === "draft" || existing.number === null) {
      throw notFound("Question");
    }
    // Do not disclose campaigns the actor cannot even see.
    if (!canViewCampaign(actor, existing)) throw notFound("Question");
    assert(canEditCampaign(actor, existing), "You cannot edit this question.");

    const category = await getCategoryBySlug(data.categorySlug, tx);
    if (!category) {
      throw validationFailed("Please fix the highlighted fields.", {
        categorySlug: ["Choose a category."],
      });
    }

    await tx.insert(campaignRevisions).values({
      campaignId,
      editorId: actor.userId,
      snapshot: {
        title: existing.title,
        description: existing.description,
        categoryId: existing.categoryId,
        whyItMatters: existing.whyItMatters,
        knownSoFar: existing.knownSoFar,
        previousAttempts: existing.previousAttempts,
        suggestedApproaches: existing.suggestedApproaches,
        successCriteria: existing.successCriteria,
        goalResearchMinutes: existing.goalResearchMinutes,
      },
    });

    const slug = slugify(data.title);
    await tx
      .update(campaigns)
      .set({ ...contentValues(data, category.id), slug, editedAt: now() })
      .where(eq(campaigns.id, campaignId));
    await replaceOwnerSources(tx, campaignId, existing.ownerId, data.sources);

    await recordEvent(tx, {
      campaignId,
      type: "campaign_updated",
      summary: "updated the question details",
      subjectType: "campaign",
      subjectId: campaignId,
      actorUserId: actor.userId,
    });
    return { number: existing.number, slug };
  });
}

/** Current content in the shape the edit form expects. */
export async function getCampaignForEdit(
  maybeActor: MaybeActor,
  number: number,
  db: Db = getDb(),
): Promise<(CampaignDraftInput & { id: string; number: number; slug: string }) | null> {
  const row = await findCampaignByNumber(number, db);
  if (!row || row.status === "draft" || row.number === null || row.slug === null) return null;
  if (!canViewCampaign(maybeActor, row) || !canEditCampaign(maybeActor, row)) return null;
  const [category] = await db
    .select({ slug: categories.slug })
    .from(categories)
    .where(eq(categories.id, row.categoryId!));
  const links = await db
    .select({ url: sources.url, title: sources.title })
    .from(sources)
    .where(and(eq(sources.campaignId, row.id), eq(sources.origin, "owner")))
    .orderBy(asc(sources.createdAt), asc(sources.id));
  return {
    id: row.id,
    number: row.number,
    slug: row.slug,
    title: row.title,
    description: row.description,
    categorySlug: category?.slug ?? "",
    whyItMatters: row.whyItMatters ?? "",
    knownSoFar: row.knownSoFar ?? "",
    previousAttempts: row.previousAttempts ?? "",
    suggestedApproaches: row.suggestedApproaches ?? "",
    successCriteria: row.successCriteria ?? "",
    sources: links.map((link) => ({ url: link.url, title: link.title === link.url ? "" : link.title })),
    goalResearchHours: row.goalResearchMinutes ? Math.round(row.goalResearchMinutes / 60) : null,
  };
}

// ---------------------------------------------------------------------------
// Research status
// ---------------------------------------------------------------------------

const RESEARCH_ORDER: ResearchStatus[] = [
  "open",
  "investigating",
  "findings_reported",
  "breakthrough",
  "resolved",
];

/** Move research status forward only; it never regresses automatically. */
export async function advanceResearchStatus(
  db: Db,
  campaignId: string,
  to: ResearchStatus,
): Promise<void> {
  const earlier = RESEARCH_ORDER.slice(0, RESEARCH_ORDER.indexOf(to));
  if (earlier.length === 0) return;
  await db
    .update(campaigns)
    .set({ researchStatus: to })
    .where(and(eq(campaigns.id, campaignId), inArray(campaigns.researchStatus, earlier)));
}
