import { and, eq, sql } from "drizzle-orm";
import { type MaybeActor, requireActor } from "@/auth/policies";
import { type Db, getDb } from "@/db/client";
import { campaignFollowers, campaigns, campaignVotes } from "@/db/schema";
import { now } from "@/lib/clock";
import { forbidden, notFound } from "@/lib/errors";

/**
 * Upvotes and follows. Both are idempotent: asking for a state that already
 * holds changes nothing, so retries and double clicks can never inflate a
 * counter. The counter only moves when a row was actually inserted or deleted.
 */

async function requireInteractiveCampaign(db: Db, campaignId: string) {
  const [campaign] = await db
    .select({ id: campaigns.id, status: campaigns.status })
    .from(campaigns)
    .where(eq(campaigns.id, campaignId));
  if (!campaign || campaign.status === "draft" || campaign.status === "removed") {
    throw notFound("Question");
  }
  if (campaign.status === "suspended") {
    throw forbidden("This question is suspended and cannot be interacted with.");
  }
  return campaign;
}

export type VoteResult = { voted: boolean; upvoteCount: number };

export async function setVote(
  maybeActor: MaybeActor,
  campaignId: string,
  voted: boolean,
  db: Db = getDb(),
): Promise<VoteResult> {
  const actor = requireActor(maybeActor);
  return db.transaction(async (tx) => {
    await requireInteractiveCampaign(tx, campaignId);

    let delta = 0;
    if (voted) {
      const inserted = await tx
        .insert(campaignVotes)
        .values({ campaignId, userId: actor.userId, createdAt: now() })
        .onConflictDoNothing()
        .returning({ userId: campaignVotes.userId });
      delta = inserted.length;
    } else {
      const deleted = await tx
        .delete(campaignVotes)
        .where(and(eq(campaignVotes.campaignId, campaignId), eq(campaignVotes.userId, actor.userId)))
        .returning({ userId: campaignVotes.userId });
      delta = -deleted.length;
    }

    const [row] =
      delta === 0
        ? await tx
            .select({ upvoteCount: campaigns.upvoteCount })
            .from(campaigns)
            .where(eq(campaigns.id, campaignId))
        : await tx
            .update(campaigns)
            .set({ upvoteCount: sql`${campaigns.upvoteCount} + ${delta}` })
            .where(eq(campaigns.id, campaignId))
            .returning({ upvoteCount: campaigns.upvoteCount });
    return { voted, upvoteCount: row!.upvoteCount };
  });
}

export type FollowResult = { following: boolean; followerCount: number };

export async function setFollow(
  maybeActor: MaybeActor,
  campaignId: string,
  following: boolean,
  db: Db = getDb(),
): Promise<FollowResult> {
  const actor = requireActor(maybeActor);
  return db.transaction(async (tx) => {
    await requireInteractiveCampaign(tx, campaignId);

    let delta = 0;
    if (following) {
      const inserted = await tx
        .insert(campaignFollowers)
        .values({ campaignId, userId: actor.userId, createdAt: now() })
        .onConflictDoNothing()
        .returning({ userId: campaignFollowers.userId });
      delta = inserted.length;
    } else {
      const deleted = await tx
        .delete(campaignFollowers)
        .where(
          and(
            eq(campaignFollowers.campaignId, campaignId),
            eq(campaignFollowers.userId, actor.userId),
          ),
        )
        .returning({ userId: campaignFollowers.userId });
      delta = -deleted.length;
    }

    const [row] =
      delta === 0
        ? await tx
            .select({ followerCount: campaigns.followerCount })
            .from(campaigns)
            .where(eq(campaigns.id, campaignId))
        : await tx
            .update(campaigns)
            .set({ followerCount: sql`${campaigns.followerCount} + ${delta}` })
            .where(eq(campaigns.id, campaignId))
            .returning({ followerCount: campaigns.followerCount });
    return { following, followerCount: row!.followerCount };
  });
}
