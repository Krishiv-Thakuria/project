import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { type Actor } from "@/auth/policies";
import { isReservedUsername, USERNAME_HELP, USERNAME_PATTERN } from "@/auth/usernames";
import { type Db, getDb } from "@/db/client";
import {
  account,
  apiCredentials,
  auditLog,
  breakthroughs,
  campaignFollowers,
  campaigns,
  contributions,
  contributorAcknowledgments,
  findings,
  notificationPreferences,
  notifications,
  profiles,
  session,
  user,
  type AcknowledgmentRole,
  type ContributionStatus,
  type FindingStatus,
  type UserRole,
} from "@/db/schema";
import { now } from "@/lib/clock";
import { conflict, isUniqueViolation, notFound, validationFailed } from "@/lib/errors";
import { tidyMultiline } from "@/lib/text";
import { normalizeExternalUrl } from "@/lib/urls";
import { fieldErrorsFrom } from "../campaigns/schemas";
import { closeContributionAccess, transitionContribution } from "../contributions/contributions";
import { OPEN_CONTRIBUTION_STATUSES } from "../contributions/state";
import { IMPACT_WEIGHTS, type ImpactCounts } from "./impact";

/**
 * Per-person impact counts, restricted to what each person has chosen to make
 * public. Work done under a private contribution is never attributed.
 */
function impactCtes() {
  return sql`
    f as (
      select f.author_user_id as user_id,
        count(*) filter (where f.status = 'verified') as verified,
        count(*) filter (where f.status = 'corroborated') as corroborated,
        count(*) as total
      from findings f
      join campaigns c on c.id = f.campaign_id and c.status in ('published', 'archived')
      left join contributions co on co.id = f.contribution_id
      where f.removed_at is null and coalesce(co.is_public, true)
      group by 1),
    v as (
      select v.reviewer_user_id as user_id, count(distinct v.finding_id) as verifications
      from verification_records v
      join findings f on f.id = v.finding_id
        and f.removed_at is null and f.author_user_id <> v.reviewer_user_id
      join campaigns c on c.id = f.campaign_id and c.status in ('published', 'archived')
      left join agent_sessions s on s.id = v.reviewer_session_id
      left join contributions co on co.id = s.contribution_id
      where v.outcome <> 'inconclusive' and coalesce(co.is_public, true)
      group by 1),
    t as (
      select ts.user_id, count(distinct ts.task_id) as tasks
      from task_submissions ts
      join research_tasks rt on rt.id = ts.task_id and rt.status = 'verified'
      join campaigns c on c.id = rt.campaign_id and c.status in ('published', 'archived')
      join agent_sessions s on s.id = ts.agent_session_id
      join contributions co on co.id = s.contribution_id and co.is_public
      group by 1),
    b as (
      select a.user_id, count(distinct a.breakthrough_id) as breakthroughs
      from contributor_acknowledgments a
      join breakthroughs br on br.id = a.breakthrough_id and br.status = 'published'
      where a.role in ('finding_author', 'independent_verifier', 'scholarly_contribution')
      group by 1),
    r as (
      select co.user_id, sum(co.recorded_seconds) as seconds, count(distinct co.campaign_id) as campaigns
      from contributions co
      join campaigns c on c.id = co.campaign_id and c.status in ('published', 'archived')
      where co.is_public and co.first_connected_at is not null
      group by 1)`;
}

const scoreSql = sql`(
  coalesce(f.verified, 0) * ${IMPACT_WEIGHTS.verifiedFinding}::int
  + coalesce(f.corroborated, 0) * ${IMPACT_WEIGHTS.corroboratedFinding}::int
  + coalesce(v.verifications, 0) * ${IMPACT_WEIGHTS.independentVerification}::int
  + coalesce(t.tasks, 0) * ${IMPACT_WEIGHTS.acceptedTask}::int
  + coalesce(b.breakthroughs, 0) * ${IMPACT_WEIGHTS.breakthroughCredit}::int)`;

export type ContributorStats = ImpactCounts & {
  score: number;
  findings: number;
  recordedSeconds: number;
  campaignsContributedTo: number;
};

export type LeaderboardEntry = ContributorStats & {
  rank: number;
  username: string | null;
  name: string;
  isDemo: boolean;
};

type StatsRow = {
  id: string;
  username: string | null;
  name: string;
  is_demo: boolean;
  verified: string | number;
  corroborated: string | number;
  total: string | number;
  verifications: string | number;
  tasks: string | number;
  breakthroughs: string | number;
  seconds: string | number;
  campaigns: string | number;
  score: string | number;
};

function toStats(row: StatsRow): ContributorStats {
  return {
    score: Number(row.score),
    verifiedFindings: Number(row.verified),
    corroboratedFindings: Number(row.corroborated),
    independentVerifications: Number(row.verifications),
    acceptedTasks: Number(row.tasks),
    breakthroughCredits: Number(row.breakthroughs),
    findings: Number(row.total),
    recordedSeconds: Number(row.seconds),
    campaignsContributedTo: Number(row.campaigns),
  };
}

const statsColumns = sql`
  u.id, u.username, u.name, u.is_demo,
  coalesce(f.verified, 0) as verified,
  coalesce(f.corroborated, 0) as corroborated,
  coalesce(f.total, 0) as total,
  coalesce(v.verifications, 0) as verifications,
  coalesce(t.tasks, 0) as tasks,
  coalesce(b.breakthroughs, 0) as breakthroughs,
  coalesce(r.seconds, 0) as seconds,
  coalesce(r.campaigns, 0) as campaigns,
  ${scoreSql} as score`;

const statsJoins = sql`
  left join f on f.user_id = u.id
  left join v on v.user_id = u.id
  left join t on t.user_id = u.id
  left join b on b.user_id = u.id
  left join r on r.user_id = u.id`;

/**
 * Contributors ranked by impact score, then by findings, with research time
 * only as the final tie-breaker.
 */
export async function getLeaderboard(
  options: { limit?: number } = {},
  db: Db = getDb(),
): Promise<LeaderboardEntry[]> {
  const limit = Math.min(options.limit ?? 50, 200);
  const result = await db.execute<StatsRow>(sql`
    with ${impactCtes()}
    select ${statsColumns}
    from users u ${statsJoins}
    where u.deleted_at is null
      and (${scoreSql} > 0 or coalesce(f.total, 0) > 0 or coalesce(r.seconds, 0) > 0)
    order by score desc, total desc, seconds desc, u.created_at asc
    limit ${limit}`);
  return result.rows.map((row, index) => ({
    rank: index + 1,
    username: row.username,
    name: row.name,
    isDemo: row.is_demo,
    ...toStats(row),
  }));
}

export async function getContributorStats(userId: string, db: Db = getDb()): Promise<ContributorStats> {
  const result = await db.execute<StatsRow>(sql`
    with ${impactCtes()}
    select ${statsColumns}
    from users u ${statsJoins}
    where u.id = ${userId}`);
  const row = result.rows[0];
  if (!row) {
    return {
      score: 0,
      verifiedFindings: 0,
      corroboratedFindings: 0,
      independentVerifications: 0,
      acceptedTasks: 0,
      breakthroughCredits: 0,
      findings: 0,
      recordedSeconds: 0,
      campaignsContributedTo: 0,
    };
  }
  return toStats(row);
}

export type PublicProfile = {
  userId: string;
  username: string;
  name: string;
  role: UserRole;
  isDemo: boolean;
  bio: string | null;
  website: string | null;
  image: string | null;
  joinedAt: string;
  stats: ContributorStats;
  questions: { number: number; slug: string; title: string; upvoteCount: number; publishedAt: string }[];
  contributions: {
    campaign: { number: number; slug: string; title: string };
    provider: string;
    status: ContributionStatus;
    recordedSeconds: number;
    isSimulated: boolean;
    firstConnectedAt: string;
  }[];
  findings: {
    number: number;
    title: string;
    status: FindingStatus;
    isSimulated: boolean;
    createdAt: string;
    campaign: { number: number; slug: string; title: string };
  }[];
  acknowledgments: { role: AcknowledgmentRole; headline: string; slug: string }[];
};

export async function getProfileByUsername(
  username: string,
  db: Db = getDb(),
): Promise<PublicProfile | null> {
  const handle = username.toLowerCase();
  if (!USERNAME_PATTERN.test(handle)) return null;
  const [person] = await db
    .select({
      id: user.id,
      username: user.username,
      name: user.name,
      role: user.role,
      isDemo: user.isDemo,
      image: user.image,
      createdAt: user.createdAt,
      bio: profiles.bio,
      website: profiles.website,
      avatarStyle: profiles.avatarStyle,
    })
    .from(user)
    .leftJoin(profiles, eq(profiles.userId, user.id))
    .where(and(eq(user.username, handle), isNull(user.deletedAt)));
  if (!person || !person.username) return null;

  const visibleCampaign = inArray(campaigns.status, ["published", "archived"]);
  const [stats, questions, contributed, authored, credits] = await Promise.all([
    getContributorStats(person.id, db),
    db
      .select({
        number: campaigns.number,
        slug: campaigns.slug,
        title: campaigns.title,
        upvoteCount: campaigns.upvoteCount,
        publishedAt: campaigns.publishedAt,
      })
      .from(campaigns)
      .where(and(eq(campaigns.ownerId, person.id), visibleCampaign))
      .orderBy(desc(campaigns.publishedAt))
      .limit(50),
    db
      .select({
        number: campaigns.number,
        slug: campaigns.slug,
        title: campaigns.title,
        provider: contributions.provider,
        status: contributions.status,
        recordedSeconds: contributions.recordedSeconds,
        isSimulated: contributions.isSimulated,
        firstConnectedAt: contributions.firstConnectedAt,
      })
      .from(contributions)
      .innerJoin(campaigns, eq(campaigns.id, contributions.campaignId))
      .where(
        and(
          eq(contributions.userId, person.id),
          eq(contributions.isPublic, true),
          sql`${contributions.firstConnectedAt} is not null`,
          visibleCampaign,
        ),
      )
      .orderBy(desc(contributions.firstConnectedAt))
      .limit(50),
    db
      .select({
        number: findings.number,
        title: findings.title,
        status: findings.status,
        isSimulated: findings.isSimulated,
        createdAt: findings.createdAt,
        campaignNumber: campaigns.number,
        campaignSlug: campaigns.slug,
        campaignTitle: campaigns.title,
      })
      .from(findings)
      .innerJoin(campaigns, eq(campaigns.id, findings.campaignId))
      .leftJoin(contributions, eq(contributions.id, findings.contributionId))
      .where(
        and(
          eq(findings.authorUserId, person.id),
          isNull(findings.removedAt),
          sql`coalesce(${contributions.isPublic}, true)`,
          visibleCampaign,
        ),
      )
      .orderBy(desc(findings.createdAt))
      .limit(50),
    db
      .select({
        role: contributorAcknowledgments.role,
        headline: breakthroughs.headline,
        slug: breakthroughs.slug,
      })
      .from(contributorAcknowledgments)
      .innerJoin(breakthroughs, eq(breakthroughs.id, contributorAcknowledgments.breakthroughId))
      .where(
        and(eq(contributorAcknowledgments.userId, person.id), eq(breakthroughs.status, "published")),
      )
      .orderBy(desc(breakthroughs.publishedAt)),
  ]);

  return {
    userId: person.id,
    username: person.username,
    name: person.name,
    role: person.role,
    isDemo: person.isDemo,
    bio: person.bio,
    website: person.website,
    image: person.avatarStyle === "provider" ? person.image : null,
    joinedAt: person.createdAt.toISOString(),
    stats,
    questions: questions.map((row) => ({
      number: row.number!,
      slug: row.slug!,
      title: row.title,
      upvoteCount: row.upvoteCount,
      publishedAt: row.publishedAt!.toISOString(),
    })),
    contributions: contributed.map((row) => ({
      campaign: { number: row.number!, slug: row.slug!, title: row.title },
      provider: row.provider,
      status: row.status,
      recordedSeconds: row.recordedSeconds,
      isSimulated: row.isSimulated,
      firstConnectedAt: row.firstConnectedAt!.toISOString(),
    })),
    findings: authored.map((row) => ({
      number: row.number,
      title: row.title,
      status: row.status,
      isSimulated: row.isSimulated,
      createdAt: row.createdAt.toISOString(),
      campaign: { number: row.campaignNumber!, slug: row.campaignSlug!, title: row.campaignTitle },
    })),
    acknowledgments: credits,
  };
}

// ---------------------------------------------------------------------------
// Account settings
// ---------------------------------------------------------------------------

export const profileInputSchema = z.object({
  name: z.string().trim().min(1, "Enter a display name.").max(60),
  bio: z.string().trim().max(400).optional().default(""),
  website: z.string().trim().max(300).optional().default(""),
  avatarStyle: z.enum(["identicon", "provider"]).default("identicon"),
  contributionsPublicByDefault: z.boolean().default(true),
});
export type ProfileInput = z.input<typeof profileInputSchema>;

export type AccountSettings = {
  userId: string;
  email: string;
  username: string | null;
  name: string;
  bio: string;
  website: string;
  avatarStyle: "identicon" | "provider";
  hasProviderImage: boolean;
  contributionsPublicByDefault: boolean;
  role: UserRole;
};

export async function getAccountSettings(actor: Actor, db: Db = getDb()): Promise<AccountSettings> {
  const [row] = await db
    .select({
      email: user.email,
      username: user.username,
      name: user.name,
      image: user.image,
      role: user.role,
      bio: profiles.bio,
      website: profiles.website,
      avatarStyle: profiles.avatarStyle,
      contributionsPublicByDefault: profiles.contributionsPublicByDefault,
    })
    .from(user)
    .leftJoin(profiles, eq(profiles.userId, user.id))
    .where(eq(user.id, actor.userId));
  if (!row) throw notFound("Account");
  return {
    userId: actor.userId,
    email: row.email,
    username: row.username,
    name: row.name,
    bio: row.bio ?? "",
    website: row.website ?? "",
    avatarStyle: row.avatarStyle ?? "identicon",
    hasProviderImage: Boolean(row.image),
    contributionsPublicByDefault: row.contributionsPublicByDefault ?? true,
    role: row.role,
  };
}

export async function updateProfile(actor: Actor, input: unknown, db: Db = getDb()): Promise<void> {
  const parsed = profileInputSchema.safeParse(input);
  if (!parsed.success) {
    throw validationFailed("Please fix the highlighted fields.", fieldErrorsFrom(parsed.error));
  }
  const data = parsed.data;
  let website: string | null = null;
  if (data.website) {
    website = normalizeExternalUrl(data.website);
    if (!website) {
      throw validationFailed("Please fix the highlighted fields.", {
        website: ["Enter a full http or https address."],
      });
    }
  }
  const at = now();
  await db.transaction(async (tx) => {
    await tx.update(user).set({ name: data.name, updatedAt: at }).where(eq(user.id, actor.userId));
    const values = {
      bio: data.bio ? tidyMultiline(data.bio) : null,
      website,
      avatarStyle: data.avatarStyle,
      contributionsPublicByDefault: data.contributionsPublicByDefault,
      updatedAt: at,
    };
    await tx
      .insert(profiles)
      .values({ userId: actor.userId, ...values, createdAt: at })
      .onConflictDoUpdate({ target: profiles.userId, set: values });
  });
}

/** Choose a username. Needed for accounts created through an OAuth provider. */
export async function setUsername(actor: Actor, input: string, db: Db = getDb()): Promise<string> {
  const username = input.trim().toLowerCase();
  if (!USERNAME_PATTERN.test(username) || isReservedUsername(username)) {
    throw validationFailed("Please choose a different username.", {
      username: [isReservedUsername(username) ? "That username is reserved." : USERNAME_HELP],
    });
  }
  try {
    await db
      .update(user)
      .set({ username, displayUsername: username, updatedAt: now() })
      .where(eq(user.id, actor.userId));
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw validationFailed("Please choose a different username.", {
        username: ["That username is taken."],
      });
    }
    throw error;
  }
  return username;
}

/** Whether a new contribution by this person should default to public. */
export async function defaultContributionVisibility(userId: string, db: Db = getDb()): Promise<boolean> {
  const [row] = await db
    .select({ value: profiles.contributionsPublicByDefault })
    .from(profiles)
    .where(eq(profiles.userId, userId));
  return row?.value ?? true;
}

/**
 * Close an account. Personal details are erased and sign-in becomes
 * impossible, but the research record (questions, findings, reviews) is kept
 * under an anonymous name so that provenance is not destroyed.
 */
export async function deleteAccount(actor: Actor, db: Db = getDb()): Promise<void> {
  const at = now();
  await db.transaction(async (tx) => {
    const [person] = await tx.select().from(user).where(eq(user.id, actor.userId)).for("update");
    if (!person || person.deletedAt) throw notFound("Account");
    if (person.role === "admin") {
      const [others] = await tx
        .select({ count: sql<number>`count(*)`.mapWith(Number) })
        .from(user)
        .where(and(eq(user.role, "admin"), isNull(user.deletedAt), sql`${user.id} <> ${actor.userId}`));
      if (!others || others.count === 0) {
        throw conflict("You are the only administrator. Promote another administrator first.");
      }
    }

    const open = await tx
      .select({ id: contributions.id })
      .from(contributions)
      .where(
        and(eq(contributions.userId, actor.userId), inArray(contributions.status, [...OPEN_CONTRIBUTION_STATUSES])),
      );
    for (const contribution of open) {
      await closeContributionAccess(tx, contribution.id, "cancelled", "Account closed");
      await transitionContribution(tx, contribution.id, "cancelled", {
        reason: "Account closed",
        actorUserId: actor.userId,
      });
    }
    await tx
      .update(apiCredentials)
      .set({ revokedAt: at, revokedReason: "Account closed" })
      .where(and(eq(apiCredentials.userId, actor.userId), isNull(apiCredentials.revokedAt)));
    // Nothing about this person stays publicly attributable.
    await tx.update(contributions).set({ isPublic: false }).where(eq(contributions.userId, actor.userId));

    const followed = await tx
      .delete(campaignFollowers)
      .where(eq(campaignFollowers.userId, actor.userId))
      .returning({ campaignId: campaignFollowers.campaignId });
    if (followed.length > 0) {
      await tx
        .update(campaigns)
        .set({ followerCount: sql`greatest(0, ${campaigns.followerCount} - 1)` })
        .where(
          inArray(
            campaigns.id,
            followed.map((row) => row.campaignId),
          ),
        );
    }
    await tx.delete(campaigns).where(and(eq(campaigns.ownerId, actor.userId), eq(campaigns.status, "draft")));
    await tx.delete(notifications).where(eq(notifications.userId, actor.userId));
    await tx.delete(notificationPreferences).where(eq(notificationPreferences.userId, actor.userId));
    await tx.delete(profiles).where(eq(profiles.userId, actor.userId));
    await tx.delete(session).where(eq(session.userId, actor.userId));
    await tx.delete(account).where(eq(account.userId, actor.userId));
    await tx
      .update(user)
      .set({
        name: "Deleted user",
        email: `deleted-${actor.userId}@deleted.invalid`,
        emailVerified: false,
        image: null,
        username: null,
        displayUsername: null,
        role: "user",
        deletedAt: at,
        updatedAt: at,
      })
      .where(eq(user.id, actor.userId));
    await tx.insert(auditLog).values({
      actorUserId: actor.userId,
      action: "account_deleted",
      subjectType: "user",
      subjectId: actor.userId,
    });
  });
}
