import { EventEmitter } from "node:events";
import { and, desc, eq, gt, inArray, lt, sql } from "drizzle-orm";
import { type Db, getDb } from "@/db/client";
import {
  activityEvents,
  type ActivitySubjectType,
  type ActivityType,
  campaigns,
  user,
} from "@/db/schema";
import { now } from "@/lib/clock";

/**
 * Campaign activity. Events are written inside the same transaction as the
 * change they describe, so the log can never disagree with the data.
 */

export type ActivityData = Record<string, string | number | boolean | null>;

export type RecordEventInput = {
  campaignId: string;
  type: ActivityType;
  /** Human-readable description of what happened. */
  summary: string;
  subjectType: ActivitySubjectType;
  subjectId: string;
  actorUserId?: string | null;
  actorSessionId?: string | null;
  /** False hides the actor's identity in public views. */
  actorPublic?: boolean;
  data?: ActivityData;
  isSimulated?: boolean;
};

export type ActivityEventView = {
  id: number;
  campaignId: string;
  type: ActivityType;
  summary: string;
  subjectType: ActivitySubjectType;
  subjectId: string;
  data: ActivityData;
  isSimulated: boolean;
  createdAt: string;
  actor: { username: string | null; name: string; isDemo: boolean } | null;
  /** Someone did this, but chose not to be named (or their account is gone). */
  anonymous: boolean;
};

// In-process wake-up for realtime streams on this server instance. Streams on
// other instances pick events up from the database on their next poll.
const globalStore = globalThis as typeof globalThis & { __unsolvedActivityBus?: EventEmitter };
const bus = (globalStore.__unsolvedActivityBus ??= new EventEmitter().setMaxListeners(0));

export function onCampaignActivity(campaignId: string, listener: () => void): () => void {
  bus.on(campaignId, listener);
  return () => bus.off(campaignId, listener);
}

export async function recordEvent(db: Db, input: RecordEventInput): Promise<number> {
  const at = now();
  const [row] = await db
    .insert(activityEvents)
    .values({
      campaignId: input.campaignId,
      type: input.type,
      summary: input.summary,
      subjectType: input.subjectType,
      subjectId: input.subjectId,
      actorUserId: input.actorUserId ?? null,
      actorSessionId: input.actorSessionId ?? null,
      actorPublic: input.actorPublic ?? true,
      data: input.data ?? {},
      isSimulated: input.isSimulated ?? false,
      createdAt: at,
    })
    .returning({ id: activityEvents.id });

  await db
    .update(campaigns)
    .set({ lastActivityAt: at })
    .where(eq(campaigns.id, input.campaignId));

  // Fire shortly after the surrounding transaction has had time to commit.
  setTimeout(() => bus.emit(input.campaignId), 60).unref?.();
  return row!.id;
}

const eventColumns = {
  id: activityEvents.id,
  campaignId: activityEvents.campaignId,
  type: activityEvents.type,
  summary: activityEvents.summary,
  subjectType: activityEvents.subjectType,
  subjectId: activityEvents.subjectId,
  data: activityEvents.data,
  isSimulated: activityEvents.isSimulated,
  createdAt: activityEvents.createdAt,
  actorPublic: activityEvents.actorPublic,
  actorUserId: activityEvents.actorUserId,
  actorUsername: user.username,
  actorName: user.name,
  actorIsDemo: user.isDemo,
  actorDeletedAt: user.deletedAt,
};

type EventRow = {
  id: number;
  campaignId: string;
  type: ActivityType;
  summary: string;
  subjectType: ActivitySubjectType;
  subjectId: string;
  data: ActivityData;
  isSimulated: boolean;
  createdAt: Date;
  actorPublic: boolean;
  actorUserId: string | null;
  actorUsername: string | null;
  actorName: string | null;
  actorIsDemo: boolean | null;
  actorDeletedAt: Date | null;
};

function toView(row: EventRow): ActivityEventView {
  const showActor = row.actorPublic && row.actorName !== null && row.actorDeletedAt === null;
  return {
    id: row.id,
    campaignId: row.campaignId,
    type: row.type,
    summary: row.summary,
    subjectType: row.subjectType,
    subjectId: row.subjectId,
    data: row.data,
    // Anything a demonstration account did is demonstration data too.
    isSimulated: row.isSimulated || (row.actorIsDemo ?? false),
    createdAt: row.createdAt.toISOString(),
    actor: showActor
      ? { username: row.actorUsername, name: row.actorName!, isDemo: row.actorIsDemo ?? false }
      : null,
    anonymous: row.actorUserId !== null && !showActor,
  };
}

/** Newest first. `before` pages backwards through history. */
export async function listCampaignEvents(
  campaignId: string,
  options: { limit?: number; before?: number; types?: ActivityType[] } = {},
  db: Db = getDb(),
): Promise<ActivityEventView[]> {
  const rows = await db
    .select(eventColumns)
    .from(activityEvents)
    .leftJoin(user, eq(user.id, activityEvents.actorUserId))
    .where(
      and(
        eq(activityEvents.campaignId, campaignId),
        options.before ? lt(activityEvents.id, options.before) : undefined,
        options.types?.length ? inArray(activityEvents.type, options.types) : undefined,
      ),
    )
    .orderBy(desc(activityEvents.id))
    .limit(Math.min(options.limit ?? 30, 100));
  return rows.map(toView);
}

/** Events after a cursor, oldest first. Used by the realtime stream. */
export async function listCampaignEventsAfter(
  campaignId: string,
  afterId: number,
  limit = 50,
  db: Db = getDb(),
): Promise<ActivityEventView[]> {
  const rows = await db
    .select(eventColumns)
    .from(activityEvents)
    .leftJoin(user, eq(user.id, activityEvents.actorUserId))
    .where(and(eq(activityEvents.campaignId, campaignId), gt(activityEvents.id, afterId)))
    .orderBy(activityEvents.id)
    .limit(limit);
  return rows.map(toView);
}

export async function latestEventId(campaignId: string, db: Db = getDb()): Promise<number> {
  const [row] = await db
    .select({ id: sql<number>`coalesce(max(${activityEvents.id}), 0)`.mapWith(Number) })
    .from(activityEvents)
    .where(eq(activityEvents.campaignId, campaignId));
  return row?.id ?? 0;
}

export type GlobalActivityView = ActivityEventView & {
  campaign: { number: number; slug: string; title: string };
};

/** Recent activity across all public campaigns, for the homepage sidebar. */
export async function listRecentPlatformActivity(
  limit = 8,
  db: Db = getDb(),
): Promise<GlobalActivityView[]> {
  const rows = await db
    .select({
      ...eventColumns,
      campaignNumber: campaigns.number,
      campaignSlug: campaigns.slug,
      campaignTitle: campaigns.title,
    })
    .from(activityEvents)
    .innerJoin(campaigns, eq(campaigns.id, activityEvents.campaignId))
    .leftJoin(user, eq(user.id, activityEvents.actorUserId))
    .where(
      and(
        eq(campaigns.status, "published"),
        inArray(activityEvents.type, [
          "contributor_joined",
          "session_started",
          "task_claimed",
          "finding_submitted",
          "hypothesis_proposed",
          "verification_completed",
          "finding_status_changed",
          "breakthrough_published",
          "campaign_published",
        ]),
      ),
    )
    .orderBy(desc(activityEvents.id))
    .limit(limit);
  return rows.map((row) => ({
    ...toView(row),
    campaign: {
      number: row.campaignNumber!,
      slug: row.campaignSlug!,
      title: row.campaignTitle,
    },
  }));
}
