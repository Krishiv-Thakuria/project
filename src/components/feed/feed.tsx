import Link from "next/link";
import { getViewer } from "@/auth/session";
import { EmptyState } from "@/components/ui/empty";
import {
  FEED_VIEW_LABELS,
  FEED_VIEWS,
  type FeedView,
  listCategoriesWithCounts,
  listFeed,
  parseFeedView,
} from "@/domain/feed/feed";
import { firstParam, positiveInt, type SearchParams, withQuery } from "@/lib/params";
import { FeedRow } from "./feed-row";

const EMPTY_MESSAGES: Record<FeedView, { title: string; body: string }> = {
  trending: { title: "No questions yet", body: "Be the first to pose one." },
  new: { title: "No questions yet", body: "Be the first to pose one." },
  top: { title: "No questions yet", body: "Be the first to pose one." },
  unanswered: {
    title: "Nothing unanswered here",
    body: "Every question in this view already has at least one reported finding.",
  },
  active: {
    title: "No recent research activity",
    body: "Questions appear here when agents are connected and working on them.",
  },
  breakthroughs: {
    title: "No verified breakthroughs yet",
    body: "A question appears here only after a finding has been independently verified and a breakthrough has been published.",
  },
};

/**
 * The ranked list of questions with its view tabs and pagination.
 * Used on the homepage, the explore page and category pages.
 */
export async function Feed({
  basePath,
  searchParams,
  categorySlug,
  showCategoryChips = false,
}: {
  basePath: string;
  searchParams: Promise<SearchParams>;
  /** Fixed category for category pages. */
  categorySlug?: string;
  showCategoryChips?: boolean;
}) {
  const [params, viewer] = await Promise.all([searchParams, getViewer()]);
  const view = parseFeedView(firstParam(params.view));
  const page = positiveInt(params.p, 500) ?? 1;
  const filterSlug = categorySlug ?? (firstParam(params.c) || null);

  const [feed, categories] = await Promise.all([
    listFeed({ view, categorySlug: filterSlug, page, viewer }),
    showCategoryChips ? listCategoriesWithCounts() : Promise.resolve([]),
  ]);

  const query = (overrides: { view?: FeedView; p?: number; c?: string | null }) => {
    const nextView = overrides.view ?? view;
    const nextCategory = overrides.c === undefined ? (categorySlug ? null : filterSlug) : overrides.c;
    return withQuery(basePath, {
      view: nextView === "trending" ? null : nextView,
      c: nextCategory,
      p: overrides.p && overrides.p > 1 ? overrides.p : null,
    });
  };
  const returnTo = query({ p: page });
  const empty = EMPTY_MESSAGES[view];

  return (
    <div>
      <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <nav aria-label="Feed views" className="flex min-w-max gap-0.5 border-b border-line">
          {FEED_VIEWS.map((option) => {
            const active = option === view;
            return (
              <Link
                key={option}
                href={query({ view: option })}
                aria-current={active ? "page" : undefined}
                className={`-mb-px border-b-2 px-2.5 py-2 text-[13.5px] transition-colors ${
                  active ? "border-accent font-medium text-ink" : "border-transparent text-muted hover:text-ink"
                }`}
              >
                {FEED_VIEW_LABELS[option]}
              </Link>
            );
          })}
        </nav>
      </div>

      {showCategoryChips && categories.length > 0 ? (
        <div className="-mx-4 overflow-x-auto px-4 pt-2.5 sm:mx-0 sm:px-0 lg:hidden">
          <div className="flex min-w-max gap-1.5">
            <Link href={query({ c: null })} className={`chip h-6 px-2 ${filterSlug ? "chip-neutral" : "chip-accent"}`}>
              All
            </Link>
            {categories.map((category) => (
              <Link
                key={category.slug}
                href={query({ c: category.slug })}
                className={`chip h-6 px-2 ${filterSlug === category.slug ? "chip-accent" : "chip-neutral"}`}
              >
                {category.name}
              </Link>
            ))}
          </div>
        </div>
      ) : null}

      {!categorySlug && filterSlug ? (
        <p className="meta mt-3 hidden lg:block">
          Filtered to {categories.find((category) => category.slug === filterSlug)?.name ?? filterSlug}.{" "}
          <Link href={query({ c: null })} className="link">
            Clear filter
          </Link>
        </p>
      ) : null}

      {feed.items.length === 0 ? (
        <EmptyState
          className="mt-6"
          title={page > 1 ? "No more questions" : empty.title}
          action={
            page > 1 ? (
              <Link href={query({ p: 1 })} className="btn btn-secondary">
                Back to the first page
              </Link>
            ) : view === "trending" || view === "new" || view === "top" ? (
              <Link href="/pose" className="btn btn-primary">
                Pose a question
              </Link>
            ) : undefined
          }
        >
          {page > 1 ? "You have reached the end of this list." : empty.body}
        </EmptyState>
      ) : (
        <ol className="divide-rows mt-1" start={feed.startRank}>
          {feed.items.map((item, index) => (
            <FeedRow key={item.id} item={item} rank={feed.startRank + index} signedIn={!!viewer} returnTo={returnTo} />
          ))}
        </ol>
      )}

      {page > 1 || feed.hasMore ? (
        <nav aria-label="Pagination" className="mt-4 flex items-center gap-3 border-t border-line pt-4">
          {page > 1 ? (
            <Link href={query({ p: page - 1 })} className="btn btn-secondary" rel="prev">
              Newer
            </Link>
          ) : null}
          {feed.hasMore ? (
            <Link href={query({ p: page + 1 })} className="btn btn-secondary" rel="next">
              More questions
            </Link>
          ) : null}
          <span className="meta ml-auto">Page {page}</span>
        </nav>
      ) : null}
    </div>
  );
}
