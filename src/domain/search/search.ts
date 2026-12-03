import { and, desc, eq, ilike, inArray, isNull, or, sql } from "drizzle-orm";
import { type Db, getDb } from "@/db/client";
import {
  breakthroughs,
  campaigns,
  categories,
  findings,
  type FindingStatus,
  type ResearchStatus,
  user,
} from "@/db/schema";
import { truncate } from "@/lib/text";

/**
 * Search over questions, findings, breakthroughs, contributors and
 * categories using PostgreSQL full-text search, with trigram similarity as a
 * typo-tolerant fallback for titles and names. All user input reaches the
 * database as bound parameters.
 */

export const SEARCH_TYPES = ["questions", "findings", "breakthroughs", "people"] as const;
export type SearchType = (typeof SEARCH_TYPES)[number];

export const MAX_QUERY_LENGTH = 200;

export function normalizeQuery(input: string | null | undefined): string {
  return (input ?? "").replace(/\s+/g, " ").trim().slice(0, MAX_QUERY_LENGTH);
}

/** Escape LIKE wildcards so user text is matched literally. */
function likePattern(query: string): string {
  return `%${query.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
}

export type QuestionHit = {
  number: number;
  slug: string;
  title: string;
  excerpt: string;
  category: { slug: string; name: string };
  researchStatus: ResearchStatus;
  upvoteCount: number;
  findingCount: number;
  isDemo: boolean;
};

export async function searchQuestions(
  rawQuery: string,
  options: { limit?: number; categorySlug?: string | null } = {},
  db: Db = getDb(),
): Promise<QuestionHit[]> {
  const query = normalizeQuery(rawQuery);
  if (query.length < 2) return [];
  const tsquery = sql`websearch_to_tsquery('english', ${query})`;
  const rank = sql<number>`(
    ts_rank_cd(${campaigns.searchVector}, ${tsquery}) * 2
    + similarity(${campaigns.title}, ${query}))`;

  const rows = await db
    .select({
      number: campaigns.number,
      slug: campaigns.slug,
      title: campaigns.title,
      description: campaigns.description,
      categorySlug: categories.slug,
      categoryName: categories.name,
      researchStatus: campaigns.researchStatus,
      upvoteCount: campaigns.upvoteCount,
      findingCount: campaigns.findingCount,
      isDemo: campaigns.isDemo,
    })
    .from(campaigns)
    .innerJoin(categories, eq(categories.id, campaigns.categoryId))
    .where(
      and(
        eq(campaigns.status, "published"),
        options.categorySlug ? eq(categories.slug, options.categorySlug) : undefined,
        or(
          sql`${campaigns.searchVector} @@ ${tsquery}`,
          sql`similarity(${campaigns.title}, ${query}) > 0.25`,
          ilike(campaigns.title, likePattern(query)),
        ),
      ),
    )
    .orderBy(sql`${rank} desc`, desc(campaigns.upvoteCount), desc(campaigns.number))
    .limit(Math.min(options.limit ?? 20, 50));

  return rows.map((row) => ({
    number: row.number!,
    slug: row.slug!,
    title: row.title,
    excerpt: truncate(row.description, 200),
    category: { slug: row.categorySlug, name: row.categoryName },
    researchStatus: row.researchStatus,
    upvoteCount: row.upvoteCount,
    findingCount: row.findingCount,
    isDemo: row.isDemo,
  }));
}

export type SimilarQuestion = {
  number: number;
  slug: string;
  title: string;
  upvoteCount: number;
  similarity: number;
};

/**
 * Likely duplicates of a title someone is typing. Combines trigram similarity
 * (near-identical wording) with full-text overlap (same subject, different
 * wording), using OR-ed terms so partial matches still surface.
 */
export async function findSimilarQuestions(
  title: string,
  options: { limit?: number; excludeId?: string | null } = {},
  db: Db = getDb(),
): Promise<SimilarQuestion[]> {
  const query = normalizeQuery(title);
  if (query.length < 8) return [];
  const anyTerm = sql`replace(plainto_tsquery('english', ${query})::text, '&', '|')::tsquery`;
  const similarity = sql<number>`similarity(${campaigns.title}, ${query})`;
  const overlap = sql<number>`ts_rank(${campaigns.searchVector}, ${anyTerm})`;

  const rows = await db
    .select({
      number: campaigns.number,
      slug: campaigns.slug,
      title: campaigns.title,
      upvoteCount: campaigns.upvoteCount,
      similarity: similarity.mapWith(Number),
      overlap: overlap.mapWith(Number),
    })
    .from(campaigns)
    .where(
      and(
        eq(campaigns.status, "published"),
        options.excludeId ? sql`${campaigns.id} <> ${options.excludeId}` : undefined,
        or(sql`${similarity} > 0.3`, sql`${overlap} > 0.25`),
      ),
    )
    .orderBy(sql`(${similarity} + ${overlap}) desc`, desc(campaigns.upvoteCount))
    .limit(Math.min(options.limit ?? 5, 10));

  return rows.map((row) => ({
    number: row.number!,
    slug: row.slug!,
    title: row.title,
    upvoteCount: row.upvoteCount,
    similarity: Math.max(row.similarity, Math.min(1, row.overlap)),
  }));
}

export type FindingHit = {
  number: number;
  title: string;
  excerpt: string;
  status: FindingStatus;
  isSimulated: boolean;
  campaign: { number: number; slug: string; title: string };
};

export async function searchFindings(
  rawQuery: string,
  options: { limit?: number } = {},
  db: Db = getDb(),
): Promise<FindingHit[]> {
  const query = normalizeQuery(rawQuery);
  if (query.length < 2) return [];
  const tsquery = sql`websearch_to_tsquery('english', ${query})`;
  const rows = await db
    .select({
      number: findings.number,
      title: findings.title,
      summary: findings.summary,
      status: findings.status,
      isSimulated: findings.isSimulated,
      campaignNumber: campaigns.number,
      campaignSlug: campaigns.slug,
      campaignTitle: campaigns.title,
    })
    .from(findings)
    .innerJoin(campaigns, eq(campaigns.id, findings.campaignId))
    .where(
      and(
        inArray(campaigns.status, ["published", "archived"]),
        isNull(findings.removedAt),
        or(
          sql`${findings.searchVector} @@ ${tsquery}`,
          sql`similarity(${findings.title}, ${query}) > 0.3`,
        ),
      ),
    )
    .orderBy(
      sql`(ts_rank_cd(${findings.searchVector}, ${tsquery}) * 2 + similarity(${findings.title}, ${query})) desc`,
      desc(findings.createdAt),
    )
    .limit(Math.min(options.limit ?? 20, 50));

  return rows.map((row) => ({
    number: row.number,
    title: row.title,
    excerpt: truncate(row.summary, 200),
    status: row.status,
    isSimulated: row.isSimulated,
    campaign: {
      number: row.campaignNumber!,
      slug: row.campaignSlug!,
      title: row.campaignTitle,
    },
  }));
}

export type BreakthroughHit = {
  slug: string;
  headline: string;
  excerpt: string;
  publishedAt: string;
  campaign: { number: number; slug: string; title: string };
};

export async function searchBreakthroughs(
  rawQuery: string,
  options: { limit?: number } = {},
  db: Db = getDb(),
): Promise<BreakthroughHit[]> {
  const query = normalizeQuery(rawQuery);
  if (query.length < 2) return [];
  const tsquery = sql`websearch_to_tsquery('english', ${query})`;
  const rows = await db
    .select({
      slug: breakthroughs.slug,
      headline: breakthroughs.headline,
      explanation: breakthroughs.explanation,
      publishedAt: breakthroughs.publishedAt,
      campaignNumber: campaigns.number,
      campaignSlug: campaigns.slug,
      campaignTitle: campaigns.title,
    })
    .from(breakthroughs)
    .innerJoin(campaigns, eq(campaigns.id, breakthroughs.campaignId))
    .where(
      and(
        inArray(breakthroughs.status, ["published", "disputed"]),
        inArray(campaigns.status, ["published", "archived"]),
        or(
          sql`${breakthroughs.searchVector} @@ ${tsquery}`,
          ilike(breakthroughs.headline, likePattern(query)),
        ),
      ),
    )
    .orderBy(sql`ts_rank_cd(${breakthroughs.searchVector}, ${tsquery}) desc`, desc(breakthroughs.publishedAt))
    .limit(Math.min(options.limit ?? 20, 50));

  return rows.map((row) => ({
    slug: row.slug,
    headline: row.headline,
    excerpt: truncate(row.explanation, 200),
    publishedAt: (row.publishedAt ?? new Date(0)).toISOString(),
    campaign: {
      number: row.campaignNumber!,
      slug: row.campaignSlug!,
      title: row.campaignTitle,
    },
  }));
}

export type PersonHit = { username: string; name: string; isDemo: boolean };

export async function searchPeople(
  rawQuery: string,
  options: { limit?: number } = {},
  db: Db = getDb(),
): Promise<PersonHit[]> {
  const query = normalizeQuery(rawQuery).replace(/^@/, "");
  if (query.length < 2) return [];
  const rows = await db
    .select({ username: user.username, name: user.name, isDemo: user.isDemo })
    .from(user)
    .where(
      and(
        isNull(user.deletedAt),
        sql`${user.username} is not null`,
        or(
          ilike(user.username, likePattern(query)),
          ilike(user.name, likePattern(query)),
          sql`similarity(${user.name}, ${query}) > 0.35`,
        ),
      ),
    )
    .orderBy(
      sql`greatest(similarity(${user.username}, ${query}), similarity(${user.name}, ${query})) desc`,
      user.username,
    )
    .limit(Math.min(options.limit ?? 20, 50));
  return rows.map((row) => ({ username: row.username!, name: row.name, isDemo: row.isDemo }));
}

export type CategoryHit = { slug: string; name: string; description: string };

export async function searchCategories(rawQuery: string, db: Db = getDb()): Promise<CategoryHit[]> {
  const query = normalizeQuery(rawQuery);
  if (query.length < 2) return [];
  return db
    .select({ slug: categories.slug, name: categories.name, description: categories.description })
    .from(categories)
    .where(
      or(
        ilike(categories.name, likePattern(query)),
        sql`similarity(${categories.name}, ${query}) > 0.4`,
      ),
    )
    .orderBy(categories.sortOrder)
    .limit(5);
}

export type SearchResults = {
  query: string;
  questions: QuestionHit[];
  findings: FindingHit[];
  breakthroughs: BreakthroughHit[];
  people: PersonHit[];
  categories: CategoryHit[];
};

export async function searchEverything(
  rawQuery: string,
  options: { categorySlug?: string | null } = {},
  db: Db = getDb(),
): Promise<SearchResults> {
  const query = normalizeQuery(rawQuery);
  if (query.length < 2) {
    return { query, questions: [], findings: [], breakthroughs: [], people: [], categories: [] };
  }
  const [questions, findingHits, breakthroughHits, people, categoryHits] = await Promise.all([
    searchQuestions(query, { limit: 30, categorySlug: options.categorySlug }, db),
    searchFindings(query, { limit: 20 }, db),
    searchBreakthroughs(query, { limit: 10 }, db),
    searchPeople(query, { limit: 10 }, db),
    searchCategories(query, db),
  ]);
  return {
    query,
    questions,
    findings: findingHits,
    breakthroughs: breakthroughHits,
    people,
    categories: categoryHits,
  };
}
