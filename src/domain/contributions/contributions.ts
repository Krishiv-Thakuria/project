import { and, desc, eq, inArray, isNull, lte, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { type Actor, isModerator, type MaybeActor, requireActor } from "@/auth/policies";
import { type Db, getDb } from "@/db/client";
import {
  agentSessions,
  apiCredentials,
  campaigns,
  contributions,
  LIMIT_KINDS,
  profiles,
  user,
  type ContributionStatus,
  type LimitEnforceability,
  type LimitKind,
} from "@/db/schema";
import { addHours, now } from "@/lib/clock";
import { conflict, DomainError, forbidden, isUniqueViolation, notFound, validationFailed } from "@/lib/errors";
import { getProvider, resolveLimit } from "@/integration/providers/registry";
import { recordEvent } from "../activity/events";
import { fieldErrorsFrom } from "../campaigns/schemas";
import { notifyCampaignAudience, notifyUsers } from "../notifications/notifications";
import { CONNECT_WINDOW_HOURS } from "../research/config";
import { releaseSessionLeases } from "../research/leases";
import {
  assertContributionTransition,
  CONTRIBUTION_STATUS_LABELS,
  LIVE_SESSION_STATUSES,
  OPEN_CONTRIBUTION_STATUSES,
} from "./state";

type ContributionRow = typeof contributions.$inferSelect;

export const DURATION_PRESETS = [15, 30, 60, 180] as const;
export const PERCENT_PRESETS = [1, 5, 10] as const;
export const DURATION_LIMITS = { minMinutes: 5, maxMinutes: 24 * 60 } as const;

export const contributionInputSchema = z
  .object({
    provider: z.string().min(1, "Choose an agent."),
    limitKind: z.enum(LIMIT_KINDS),
    minutes: z
      .number()
      .int("Use whole minutes.")
      .min(DURATION_LIMITS.minMinutes, `Contribute at least ${DURATION_LIMITS.minMinutes} minutes.`)
      .max(DURATION_LIMITS.maxMinutes, "A single contribution can be at most 24 hours.")
      .optional(),
    percent: z
      .number()
      .gt(0, "Enter a percentage above 0.")
      .max(100, "A percentage cannot exceed 100.")
      .optional(),
    isPublic: z.boolean().optional(),
  })
  .superRefine((value, ctx) => {
    if (value.limitKind === "duration" && value.minutes === undefined) {
      ctx.addIssue({ code: "custom", path: ["minutes"], message: "Choose how long to contribute." });
    }
    if (value.limitKind === "subscription_percent" && value.percent === undefined) {
      ctx.addIssue({ code: "custom", path: ["percent"], message: "Choose a percentage." });
    }
  });
export type ContributionInput = z.infer<typeof contributionInputSchema>;

/**
 * Record someone's intent to contribute an agent. This creates a
 * `pending_connection` record and nothing more: no session exists and no
 * activity is shown until an agent actually connects.
 */
export async function createContribution(
  maybeActor: MaybeActor,
  campaignId: string,
  input: unknown,
  options: { isSimulated?: boolean } = {},
  db: Db = getDb(),
): Promise<{ id: string }> {
  const actor = requireActor(maybeActor);
  const parsed = contributionInputSchema.safeParse(input);
  if (!parsed.success) {
    throw validationFailed("Please fix the highlighted fields.", fieldErrorsFrom(parsed.error));
  }
  const data = parsed.data;

  const adapter = getProvider(data.provider);
  if (!adapter) {
    throw validationFailed("Please fix the highlighted fields.", {
      provider: ["That agent is not supported."],
    });
  }
  // Never accept a limit the provider integration cannot back.
  const limit = resolveLimit(adapter, data.limitKind);
  if (!limit.available) {
    throw new DomainError("capability_unsupported", limit.explanation, 422, {
      provider: adapter.key,
      limitKind: data.limitKind,
    });
  }

  const [campaign] = await db
    .select({ id: campaigns.id, status: campaigns.status })
    .from(campaigns)
    .where(eq(campaigns.id, campaignId));
  if (!campaign || campaign.status === "draft" || campaign.status === "removed") {
    throw notFound("Question");
  }
  if (campaign.status !== "published") {
    throw forbidden("This question is not accepting contributions right now.");
  }

  const [profile] = await db
    .select({ publicByDefault: profiles.contributionsPublicByDefault })
    .from(profiles)
    .where(eq(profiles.userId, actor.userId));
  const at = now();

  try {
    const [created] = await db
      .insert(contributions)
      .values({
        campaignId,
        userId: actor.userId,
        provider: adapter.key,
        limitKind: data.limitKind,
        requestedMinutes: data.limitKind === "duration" ? data.minutes! : null,
        requestedPercent: data.limitKind === "subscription_percent" ? data.percent! : null,
        limitEnforceability: limit.enforceability,
        isPublic: data.isPublic ?? profile?.publicByDefault ?? true,
        isSimulated: options.isSimulated ?? false,
        connectBy: addHours(at, CONNECT_WINDOW_HOURS),
        createdAt: at,
      })
      .returning({ id: contributions.id });
    return { id: created!.id };
  } catch (error) {
    if (isUniqueViolation(error, "contributions_one_open_key")) {
      const [existing] = await db
        .select({ id: contributions.id })
        .from(contributions)
        .where(
          and(
            eq(contributions.campaignId, campaignId),
            eq(contributions.userId, actor.userId),
            inArray(contributions.status, [...OPEN_CONTRIBUTION_STATUSES]),
          ),
        );
      throw conflict("You already have an open contribution to this question.", {
        contributionId: existing?.id ?? null,
      });
    }
    throw error;
  }
}

// ---------------------------------------------------------------------------
// Status changes
// ---------------------------------------------------------------------------

type TransitionOptions = {
  reason?: string | null;
  /** The person causing the change, if any; they are not notified about it. */
  actorUserId?: string | null;
  sessionId?: string | null;
};

/**
 * The only place a contribution's status changes. Enforces the state machine,
 * keeps the campaign's contributor count honest, and notifies the contributor.
 */
export async function transitionContribution(
  db: Db,
  contributionId: string,
  to: ContributionStatus,
  options: TransitionOptions = {},
): Promise<ContributionRow> {
  const [current] = await db
    .select()
    .from(contributions)
    .where(eq(contributions.id, contributionId))
    .for("update");
  if (!current) throw notFound("Contribution");
  if (current.status === to) return current;
  assertContributionTransition(current.status, to);

  const at = now();
  const isFirstConnection = to === "active" && current.firstConnectedAt === null;
  const terminal = ["completed", "cancelled", "failed", "expired"].includes(to);

  const [updated] = await db
    .update(contributions)
    .set({
      status: to,
      statusReason: options.reason ?? null,
      firstConnectedAt: isFirstConnection ? at : current.firstConnectedAt,
      endedAt: terminal ? at : null,
      // A paused contribution gets a fresh window in which to reconnect.
      connectBy: to === "paused" ? addHours(at, CONNECT_WINDOW_HOURS) : current.connectBy,
    })
    .where(eq(contributions.id, contributionId))
    .returning();

  const [campaign] = await db
    .select({ number: campaigns.number, slug: campaigns.slug, title: campaigns.title, ownerId: campaigns.ownerId })
    .from(campaigns)
    .where(eq(campaigns.id, current.campaignId));

  if (isFirstConnection) {
    // Count each person once per campaign, however many contributions they make.
    const [earlier] = await db
      .select({ id: contributions.id })
      .from(contributions)
      .where(
        and(
          eq(contributions.campaignId, current.campaignId),
          eq(contributions.userId, current.userId),
          ne(contributions.id, current.id),
          sql`${contributions.firstConnectedAt} IS NOT NULL`,
        ),
      )
      .limit(1);
    if (!earlier) {
      await db
        .update(campaigns)
        .set({ contributorCount: sql`${campaigns.contributorCount} + 1` })
        .where(eq(campaigns.id, current.campaignId));
      await recordEvent(db, {
        campaignId: current.campaignId,
        type: "contributor_joined",
        summary: "joined the investigation",
        subjectType: "contribution",
        subjectId: current.id,
        actorUserId: current.userId,
        actorSessionId: options.sessionId ?? null,
        actorPublic: current.isPublic,
        data: { provider: current.provider },
        isSimulated: current.isSimulated,
      });
      if (campaign) {
        await notifyUsers(
          db,
          [campaign.ownerId],
          {
            type: "campaign_update",
            title: "A new contributor joined your question",
            body: campaign.title,
            url: `/q/${campaign.number}/${campaign.slug}/activity`,
            campaignId: current.campaignId,
          },
          { excludeUserId: current.userId },
        );
      }
    }
  }

  await notifyUsers(
    db,
    [current.userId],
    {
      type: "contribution_status",
      title: `Your contribution is now ${CONTRIBUTION_STATUS_LABELS[to].toLowerCase()}`,
      body: options.reason ?? campaign?.title ?? null,
      url: `/contributions/${current.id}`,
      campaignId: current.campaignId,
    },
    { excludeUserId: options.actorUserId ?? null },
  );
  return updated!;
}

/** End every live session of a contribution and withdraw its credentials. */
export async function closeContributionAccess(
  db: Db,
  contributionId: string,
  sessionStatus: "completed" | "cancelled" | "failed" | "expired",
  reason: string,
): Promise<void> {
  const at = now();
  const live = await db
    .select({ id: agentSessions.id, campaignId: agentSessions.campaignId, userId: agentSessions.userId, provider: agentSessions.provider, isSimulated: agentSessions.isSimulated })
    .from(agentSessions)
    .where(
      and(
        eq(agentSessions.contributionId, contributionId),
        inArray(agentSessions.status, [...LIVE_SESSION_STATUSES]),
      ),
    )
    .for("update");
  for (const session of live) {
    await releaseSessionLeases(db, session.id, reason);
    await db
      .update(agentSessions)
      .set({ status: sessionStatus, endedAt: at, endReason: reason })
      .where(eq(agentSessions.id, session.id));
  }
  await db
    .update(apiCredentials)
    .set({ revokedAt: at, revokedReason: reason })
    .where(and(eq(apiCredentials.contributionId, contributionId), isNull(apiCredentials.revokedAt)));
}

/**
 * Stop contributing. The contributor (or a moderator) can do this at any
 * time: credentials are revoked immediately, held tasks go back to the pool,
 * and the agent is told to stop on its next request.
 */
export async function cancelContribution(
  maybeActor: MaybeActor,
  contributionId: string,
  db: Db = getDb(),
): Promise<void> {
  const actor = requireActor(maybeActor);
  await db.transaction(async (tx) => {
    const [current] = await tx
      .select()
      .from(contributions)
      .where(eq(contributions.id, contributionId))
      .for("update");
    // Other people's contributions are indistinguishable from missing ones.
    if (!current || (current.userId !== actor.userId && !isModerator(actor))) {
      throw notFound("Contribution");
    }
    const reason =
      current.userId === actor.userId ? "Stopped by the contributor" : "Stopped by a moderator";
    await closeContributionAccess(tx, contributionId, "cancelled", reason);
    await transitionContribution(tx, contributionId, "cancelled", {
      reason,
      actorUserId: actor.userId,
    });
  });
}

export async function setContributionVisibility(
  maybeActor: MaybeActor,
  contributionId: string,
  isPublic: boolean,
  db: Db = getDb(),
): Promise<void> {
  const actor = requireActor(maybeActor);
  const updated = await db
    .update(contributions)
    .set({ isPublic })
    .where(and(eq(contributions.id, contributionId), eq(contributions.userId, actor.userId)))
    .returning({ id: contributions.id });
  if (updated.length === 0) throw notFound("Contribution");
}

/** Lapse contributions that never connected, or stayed paused too long. */
export async function expireStaleContributions(db: Db = getDb()): Promise<number> {
  const at = now();
  return db.transaction(async (tx) => {
    const stale = await tx
      .select({ id: contributions.id })
      .from(contributions)
      .where(
        and(
          inArray(contributions.status, ["pending_connection", "queued", "paused"]),
          lte(contributions.connectBy, at),
        ),
      )
      .limit(500)
      .for("update", { skipLocked: true });
    for (const row of stale) {
      await closeContributionAccess(tx, row.id, "expired", "No agent connected in time");
      await transitionContribution(tx, row.id, "expired", { reason: "No agent connected in time" });
    }
    return stale.length;
  });
}

// ---------------------------------------------------------------------------
// Reading
// ---------------------------------------------------------------------------

export type ContributionView = {
  id: string;
  status: ContributionStatus;
  statusReason: string | null;
  provider: string;
  limitKind: LimitKind;
  requestedMinutes: number | null;
  requestedPercent: number | null;
  limitEnforceability: LimitEnforceability;
  isPublic: boolean;
  isSimulated: boolean;
  recordedSeconds: number;
  connectBy: string;
  createdAt: string;
  endedAt: string | null;
  campaign: { id: string; number: number; slug: string; title: string; status: string };
  /** Counts of what this contribution's sessions produced. */
  output: { sessions: number; findings: number; tasksSubmitted: number };
};

const outputColumns = {
  sessions: sql<number>`(
    select count(*) from agent_sessions s where s.contribution_id = ${contributions.id})`.mapWith(Number),
  findings: sql<number>`(
    select count(*) from findings f
    where f.contribution_id = ${contributions.id} and f.removed_at is null)`.mapWith(Number),
  tasksSubmitted: sql<number>`(
    select count(*) from task_submissions ts
    join agent_sessions s on s.id = ts.agent_session_id
    where s.contribution_id = ${contributions.id})`.mapWith(Number),
};

function toView(row: {
  contribution: ContributionRow;
  campaignNumber: number | null;
  campaignSlug: string | null;
  campaignTitle: string;
  campaignStatus: string;
  sessions: number;
  findings: number;
  tasksSubmitted: number;
}): ContributionView {
  const c = row.contribution;
  return {
    id: c.id,
    status: c.status,
    statusReason: c.statusReason,
    provider: c.provider,
    limitKind: c.limitKind,
    requestedMinutes: c.requestedMinutes,
    requestedPercent: c.requestedPercent,
    limitEnforceability: c.limitEnforceability,
    isPublic: c.isPublic,
    isSimulated: c.isSimulated,
    recordedSeconds: c.recordedSeconds,
    connectBy: c.connectBy.toISOString(),
    createdAt: c.createdAt.toISOString(),
    endedAt: c.endedAt?.toISOString() ?? null,
    campaign: {
      id: c.campaignId,
      number: row.campaignNumber!,
      slug: row.campaignSlug!,
      title: row.campaignTitle,
      status: row.campaignStatus,
    },
    output: { sessions: row.sessions, findings: row.findings, tasksSubmitted: row.tasksSubmitted },
  };
}

const viewSelection = {
  contribution: contributions,
  campaignNumber: campaigns.number,
  campaignSlug: campaigns.slug,
  campaignTitle: campaigns.title,
  campaignStatus: campaigns.status,
  ...outputColumns,
};

/** A contribution is visible to its owner and to moderators only. */
export async function getContribution(
  actor: Actor,
  contributionId: string,
  db: Db = getDb(),
): Promise<ContributionView | null> {
  const [row] = await db
    .select(viewSelection)
    .from(contributions)
    .innerJoin(campaigns, eq(campaigns.id, contributions.campaignId))
    .where(eq(contributions.id, contributionId));
  if (!row) return null;
  if (row.contribution.userId !== actor.userId && !isModerator(actor)) return null;
  return toView(row);
}

export async function listMyContributions(
  actor: Actor,
  db: Db = getDb(),
): Promise<ContributionView[]> {
  const rows = await db
    .select(viewSelection)
    .from(contributions)
    .innerJoin(campaigns, eq(campaigns.id, contributions.campaignId))
    .where(eq(contributions.userId, actor.userId))
    .orderBy(desc(contributions.createdAt))
    .limit(200);
  return rows.map(toView);
}

/** The viewer's open contribution to a campaign, if they have one. */
export async function findOpenContribution(
  userId: string,
  campaignId: string,
  db: Db = getDb(),
): Promise<{ id: string; status: ContributionStatus } | null> {
  const [row] = await db
    .select({ id: contributions.id, status: contributions.status })
    .from(contributions)
    .where(
      and(
        eq(contributions.userId, userId),
        eq(contributions.campaignId, campaignId),
        inArray(contributions.status, [...OPEN_CONTRIBUTION_STATUSES]),
      ),
    );
  return row ?? null;
}

export type CampaignContributor = {
  username: string | null;
  name: string;
  isDemo: boolean;
  providers: string[];
  recordedSeconds: number;
  findings: number;
  firstConnectedAt: string;
};

/** People with a connected, public contribution. Private ones are only counted. */
export async function listCampaignContributors(
  campaignId: string,
  db: Db = getDb(),
): Promise<{ contributors: CampaignContributor[]; anonymousCount: number }> {
  const rows = await db
    .select({
      userId: contributions.userId,
      username: user.username,
      name: user.name,
      isDemo: user.isDemo,
      deletedAt: user.deletedAt,
      isPublic: sql<boolean>`bool_or(${contributions.isPublic})`,
      providers: sql<string[]>`array_agg(distinct ${contributions.provider})`,
      recordedSeconds: sql<number>`coalesce(sum(${contributions.recordedSeconds}), 0)`.mapWith(Number),
      firstConnectedAt: sql<string>`min(${contributions.firstConnectedAt})`,
      findings: sql<number>`(
        select count(*) from findings f
        where f.campaign_id = ${campaignId} and f.author_user_id = ${contributions.userId}
          and f.removed_at is null)`.mapWith(Number),
    })
    .from(contributions)
    .innerJoin(user, eq(user.id, contributions.userId))
    .where(
      and(eq(contributions.campaignId, campaignId), sql`${contributions.firstConnectedAt} IS NOT NULL`),
    )
    .groupBy(contributions.userId, user.username, user.name, user.isDemo, user.deletedAt)
    .orderBy(sql`min(${contributions.firstConnectedAt})`);

  const visible = rows.filter((row) => row.isPublic && !row.deletedAt);
  return {
    contributors: visible.map((row) => ({
      username: row.username,
      name: row.name,
      isDemo: row.isDemo,
      providers: row.providers,
      recordedSeconds: row.recordedSeconds,
      findings: row.findings,
      firstConnectedAt: new Date(row.firstConnectedAt).toISOString(),
    })),
    anonymousCount: rows.length - visible.length,
  };
}

/** Notify a campaign's audience that its research-time goal was reached. */
export async function announceGoalReached(db: Db, campaignId: string): Promise<void> {
  const [campaign] = await db
    .select({ number: campaigns.number, slug: campaigns.slug, title: campaigns.title, ownerId: campaigns.ownerId })
    .from(campaigns)
    .where(eq(campaigns.id, campaignId));
  if (!campaign) return;
  await recordEvent(db, {
    campaignId,
    type: "goal_reached",
    summary: "The research-time goal for this question was reached",
    subjectType: "campaign",
    subjectId: campaignId,
  });
  await notifyCampaignAudience(
    db,
    campaignId,
    {
      type: "progress",
      title: "Research-time goal reached",
      body: `${campaign.title} — contributors have supplied the research time that was asked for. That is a resource milestone, not a sign the question is solved.`,
      url: `/q/${campaign.number}/${campaign.slug}`,
    },
    { alsoNotify: [campaign.ownerId] },
  );
}
