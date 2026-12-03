import { and, desc, eq, exists, gt, inArray, type SQL, sql } from "drizzle-orm";
import type { MaybeActor } from "@/auth/policies";
import { type Db, getDb } from "@/db/client";
import {
  agentSessions,
  breakthroughs,
  campaigns,
  campaignVotes,
  categories,
  contributions,
  type ResearchStatus,
  user,
} from "@/db/schema";
import { addSeconds, now as clockNow } from "@/lib/clock";
import { SESSION_LIVE_WINDOW_SECONDS } from "../research/config";
import { trendingScoreSql } from "./ranking";

export const FEED_VIEWS = [
  "trending",
  "new",
  "top",
  "unanswered",
  "active",
  "breakthroughs",
] as const;
export type FeedView = (typeof FEED_VIEWS)[number];

export const FEED_VIEW_LABELS: Record<FeedView, string> = {
  trending: "Trending",
  new: "New",
  top: "Top",
  unanswered: "Unanswered",
  active: "Recently active",
  breakthroughs: "Breakthroughs",
};

export const FEED_PAGE_SIZE = 30;

export function parseFeedView(value: string | undefined | null): FeedView {
  return FEED_VIEWS.includes(value as FeedView) ? (value as FeedView) : "trending";
}

export type FeedItem = {
  id: string;
  number: number;
  slug: string;
  title: string;
  category: { slug: string; name: string };
  author: { username: string | null; name: string };
  isDemo: boolean;
  researchStatus: ResearchStatus;
  upvoteCount: number;
  contributorCount: number;
  activeAgents: number;
  findingCount: number;
  verifiedFindingCount: number;
  recordedSeconds: number;
  publishedAt: string;
  lastActivityAt: string | null;
  hasVoted: boolean;
  /** True when some of the research counted here came from the development simulator. */
  includesSimulated: boolean;
  /** Present on the trending view; useful for debugging and tests. */
  score: number | null;
};

export type FeedPage = {
  items: FeedItem[];
  page: number;
  hasMore: boolean;
  /** Rank of the first item on this page (1-based). */
  startRank: number;
};

export type FeedQuery = {
  view?: FeedView;
  categorySlug?: string | null;
  ownerId?: string | null;
  page?: number;
  pageSize?: number;
  viewer?: MaybeActor;
  /** Reference time for ranking. Defaults to the application clock. */
  now?: Date;
};

export async function listFeed(query: FeedQuery = {}, db: Db = getDb()): Promise<FeedPage> {
  const view = query.view ?? "trending";
  const page = Math.max(1, Math.floor(query.page ?? 1));
  const pageSize = Math.min(Math.max(1, query.pageSize ?? FEED_PAGE_SIZE), 100);
  const reference = query.now ?? clockNow();
  const liveSince = addSeconds(reference, -SESSION_LIVE_WINDOW_SECONDS);

  const score = trendingScoreSql(reference);
  const latestBreakthrough = sql<Date | null>`(
    select max(${breakthroughs.publishedAt}) from ${breakthroughs}
    where ${breakthroughs.campaignId} = ${campaigns.id} and ${breakthroughs.status} = 'published')`;

  const filters: (SQL | undefined)[] = [eq(campaigns.status, "published")];
  if (query.categorySlug) filters.push(eq(categories.slug, query.categorySlug));
  if (query.ownerId) filters.push(eq(campaigns.ownerId, query.ownerId));

  let orderBy: SQL[];
  switch (view) {
    case "new":
      orderBy = [desc(campaigns.publishedAt), desc(campaigns.number)];
      break;
    case "top":
      orderBy = [desc(campaigns.upvoteCount), desc(campaigns.publishedAt), desc(campaigns.number)];
      break;
    case "unanswered":
      // Questions still waiting for their first finding, most wanted first.
      filters.push(eq(campaigns.findingCount, 0));
      filters.push(inArray(campaigns.researchStatus, ["open", "investigating"]));
      orderBy = [desc(campaigns.upvoteCount), desc(campaigns.publishedAt), desc(campaigns.number)];
      break;
    case "active":
      // Activity beyond the act of publishing.
      filters.push(gt(campaigns.lastActivityAt, campaigns.publishedAt));
      orderBy = [desc(campaigns.lastActivityAt), desc(campaigns.number)];
      break;
    case "breakthroughs":
      filters.push(
        exists(
          db
            .select({ one: sql`1` })
            .from(breakthroughs)
            .where(
              and(eq(breakthroughs.campaignId, campaigns.id), eq(breakthroughs.status, "published")),
            ),
        ),
      );
      orderBy = [sql`${latestBreakthrough} desc nulls last`, desc(campaigns.number)];
      break;
    default:
      orderBy = [sql`${score} desc`, desc(campaigns.publishedAt), desc(campaigns.number)];
  }

  const viewerId = query.viewer?.userId ?? null;
  const rows = await db
    .select({
      id: campaigns.id,
      number: campaigns.number,
      slug: campaigns.slug,
      title: campaigns.title,
      categorySlug: categories.slug,
      categoryName: categories.name,
      authorUsername: user.username,
      authorName: user.name,
      authorDeletedAt: user.deletedAt,
      isDemo: campaigns.isDemo,
      researchStatus: campaigns.researchStatus,
      upvoteCount: campaigns.upvoteCount,
      contributorCount: campaigns.contributorCount,
      findingCount: campaigns.findingCount,
      verifiedFindingCount: campaigns.verifiedFindingCount,
      recordedSeconds: campaigns.recordedSeconds,
      publishedAt: campaigns.publishedAt,
      lastActivityAt: campaigns.lastActivityAt,
      activeAgents: sql<number>`(
        select count(*) from ${agentSessions}
        where ${agentSessions.campaignId} = ${campaigns.id}
          and ${agentSessions.status} = 'active'
          and ${agentSessions.lastHeartbeatAt} > ${liveSince.toISOString()}::timestamptz)`.mapWith(Number),
      includesSimulated: sql<boolean>`exists (
        select 1 from ${contributions}
        where ${contributions.campaignId} = ${campaigns.id} and ${contributions.isSimulated})`,
      hasVoted: viewerId
        ? sql<boolean>`exists (
            select 1 from ${campaignVotes}
            where ${campaignVotes.campaignId} = ${campaigns.id}
              and ${campaignVotes.userId} = ${viewerId})`
        : sql<boolean>`false`,
      score: view === "trending" ? score : sql<number | null>`null::float8`,
    })
    .from(campaigns)
    .innerJoin(categories, eq(categories.id, campaigns.categoryId))
    .innerJoin(user, eq(user.id, campaigns.ownerId))
    .where(and(...filters))
    .orderBy(...orderBy)
    .limit(pageSize + 1)
    .offset((page - 1) * pageSize);

  const items = rows.slice(0, pageSize).map(
    (row): FeedItem => ({
      id: row.id,
      number: row.number!,
      slug: row.slug!,
      title: row.title,
      category: { slug: row.categorySlug, name: row.categoryName },
      author: row.authorDeletedAt
        ? { username: null, name: "Deleted account" }
        : { username: row.authorUsername, name: row.authorName },
      isDemo: row.isDemo,
      researchStatus: row.researchStatus,
      upvoteCount: row.upvoteCount,
      contributorCount: row.contributorCount,
      activeAgents: row.activeAgents,
      findingCount: row.findingCount,
      verifiedFindingCount: row.verifiedFindingCount,
      recordedSeconds: row.recordedSeconds,
      publishedAt: row.publishedAt!.toISOString(),
      lastActivityAt: row.lastActivityAt?.toISOString() ?? null,
      hasVoted: Boolean(row.hasVoted),
      includesSimulated: Boolean(row.includesSimulated),
      score: row.score === null ? null : Number(row.score),
    }),
  );

  return {
    items,
    page,
    hasMore: rows.length > pageSize,
    startRank: (page - 1) * pageSize + 1,
  };
}

export type CategoryCount = {
  slug: string;
  name: string;
  description: string;
  questionCount: number;
};

export async function listCategoriesWithCounts(db: Db = getDb()): Promise<CategoryCount[]> {
  // A join rather than a correlated subquery: Drizzle leaves column names
  // unqualified in single-table selects, which would make `id` ambiguous.
  return db
    .select({
      slug: categories.slug,
      name: categories.name,
      description: categories.description,
      questionCount: sql<number>`count(${campaigns.id})`.mapWith(Number),
    })
    .from(categories)
    .leftJoin(campaigns, and(eq(campaigns.categoryId, categories.id), eq(campaigns.status, "published")))
    .groupBy(categories.id)
    .orderBy(categories.sortOrder);
}
