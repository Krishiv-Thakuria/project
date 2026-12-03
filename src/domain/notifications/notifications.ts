import { and, count, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import type { Actor } from "@/auth/policies";
import { type Db, getDb } from "@/db/client";
import {
  campaignFollowers,
  campaigns,
  notificationPreferences,
  notifications,
  type NotificationType,
  user,
} from "@/db/schema";
import { now } from "@/lib/clock";
import { notFound } from "@/lib/errors";

/**
 * In-app notifications. They are written in the same transaction as the event
 * that causes them and always respect the recipient's preferences.
 */

export {
  DEFAULT_PREFERENCES,
  type NotificationPreferenceValues,
  PREFERENCE_KEYS,
  PREFERENCE_LABELS,
  type PreferenceKey,
} from "./preferences";
import { DEFAULT_PREFERENCES, type NotificationPreferenceValues } from "./preferences";

const preferenceColumn: Record<NotificationType, PgColumn> = {
  new_finding: notificationPreferences.newFindings,
  progress: notificationPreferences.progress,
  verification_outcome: notificationPreferences.verificationOutcomes,
  contribution_status: notificationPreferences.contributionStatus,
  breakthrough: notificationPreferences.breakthroughs,
  campaign_update: notificationPreferences.campaignUpdates,
};

export type NotificationContent = {
  type: NotificationType;
  title: string;
  body?: string | null;
  /** Same-origin path. */
  url: string;
  campaignId?: string | null;
};

/** Notify specific people, skipping anyone who opted out of this type. */
export async function notifyUsers(
  db: Db,
  userIds: readonly string[],
  content: NotificationContent,
  options: { excludeUserId?: string | null } = {},
): Promise<number> {
  const recipients = [...new Set(userIds)].filter((id) => id !== options.excludeUserId);
  if (recipients.length === 0) return 0;
  const column = preferenceColumn[content.type];

  const eligible = await db
    .select({ id: user.id })
    .from(user)
    .leftJoin(notificationPreferences, eq(notificationPreferences.userId, user.id))
    .where(
      and(inArray(user.id, recipients), isNull(user.deletedAt), sql`coalesce(${column}, true)`),
    );
  if (eligible.length === 0) return 0;

  const at = now();
  await db.insert(notifications).values(
    eligible.map((recipient) => ({
      userId: recipient.id,
      type: content.type,
      campaignId: content.campaignId ?? null,
      title: content.title,
      body: content.body ?? null,
      url: content.url,
      createdAt: at,
    })),
  );
  return eligible.length;
}

/** Notify everyone following a campaign, plus any extra recipients. */
export async function notifyCampaignAudience(
  db: Db,
  campaignId: string,
  content: Omit<NotificationContent, "campaignId">,
  options: { excludeUserId?: string | null; alsoNotify?: readonly string[] } = {},
): Promise<number> {
  const followers = await db
    .select({ userId: campaignFollowers.userId })
    .from(campaignFollowers)
    .where(eq(campaignFollowers.campaignId, campaignId));
  const ids = [...followers.map((row) => row.userId), ...(options.alsoNotify ?? [])];
  return notifyUsers(db, ids, { ...content, campaignId }, options);
}

export type NotificationView = {
  id: string;
  type: NotificationType;
  title: string;
  body: string | null;
  url: string;
  read: boolean;
  createdAt: string;
  campaignTitle: string | null;
};

export async function listNotifications(
  actor: Actor,
  options: { limit?: number; offset?: number; unreadOnly?: boolean } = {},
  db: Db = getDb(),
): Promise<NotificationView[]> {
  const rows = await db
    .select({
      id: notifications.id,
      type: notifications.type,
      title: notifications.title,
      body: notifications.body,
      url: notifications.url,
      readAt: notifications.readAt,
      createdAt: notifications.createdAt,
      campaignTitle: campaigns.title,
    })
    .from(notifications)
    .leftJoin(campaigns, eq(campaigns.id, notifications.campaignId))
    .where(
      and(
        eq(notifications.userId, actor.userId),
        options.unreadOnly ? isNull(notifications.readAt) : undefined,
      ),
    )
    .orderBy(desc(notifications.createdAt), desc(notifications.id))
    .limit(Math.min(options.limit ?? 50, 100))
    .offset(options.offset ?? 0);
  return rows.map((row) => ({
    id: row.id,
    type: row.type,
    title: row.title,
    body: row.body,
    url: row.url,
    read: row.readAt !== null,
    createdAt: row.createdAt.toISOString(),
    campaignTitle: row.campaignTitle,
  }));
}

export async function countUnreadNotifications(
  userId: string,
  db: Db = getDb(),
): Promise<number> {
  const [row] = await db
    .select({ value: count() })
    .from(notifications)
    .where(and(eq(notifications.userId, userId), isNull(notifications.readAt)));
  return row?.value ?? 0;
}

/** Mark one notification read. Scoped to its owner, so ids cannot be guessed across accounts. */
export async function markNotificationRead(
  actor: Actor,
  notificationId: string,
  db: Db = getDb(),
): Promise<void> {
  const updated = await db
    .update(notifications)
    .set({ readAt: now() })
    .where(and(eq(notifications.id, notificationId), eq(notifications.userId, actor.userId)))
    .returning({ id: notifications.id });
  if (updated.length === 0) throw notFound("Notification");
}

export async function markAllNotificationsRead(actor: Actor, db: Db = getDb()): Promise<number> {
  const updated = await db
    .update(notifications)
    .set({ readAt: now() })
    .where(and(eq(notifications.userId, actor.userId), isNull(notifications.readAt)))
    .returning({ id: notifications.id });
  return updated.length;
}

export async function getNotificationPreferences(
  userId: string,
  db: Db = getDb(),
): Promise<NotificationPreferenceValues> {
  const [row] = await db
    .select()
    .from(notificationPreferences)
    .where(eq(notificationPreferences.userId, userId));
  if (!row) return { ...DEFAULT_PREFERENCES };
  return {
    newFindings: row.newFindings,
    progress: row.progress,
    verificationOutcomes: row.verificationOutcomes,
    contributionStatus: row.contributionStatus,
    breakthroughs: row.breakthroughs,
    campaignUpdates: row.campaignUpdates,
  };
}

export async function updateNotificationPreferences(
  actor: Actor,
  values: NotificationPreferenceValues,
  db: Db = getDb(),
): Promise<void> {
  await db
    .insert(notificationPreferences)
    .values({ userId: actor.userId, ...values })
    .onConflictDoUpdate({
      target: notificationPreferences.userId,
      set: { ...values, updatedAt: now() },
    });
}
