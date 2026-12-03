import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { Suspense } from "react";
import { getViewer } from "@/auth/session";
import { EmptyState, ListSkeleton } from "@/components/ui/empty";
import { SearchIcon } from "@/components/ui/icons";
import { FindingStatusChip, ResearchStatusChip, SimTag } from "@/components/ui/status";
import { MAX_QUERY_LENGTH, normalizeQuery, SEARCH_TYPES, type SearchResults, type SearchType, searchEverything } from "@/domain/search/search";
import { DomainError } from "@/lib/errors";
import { campaignPath, findingId, pluralize, questionId } from "@/lib/format";
import { firstParam, withQuery } from "@/lib/params";
import { enforceRateLimit } from "@/lib/rate-limit";

export const metadata: Metadata = { title: "Search", robots: { index: false } };

const TYPE_LABELS: Record<SearchType, string> = {
  questions: "Questions",
  findings: "Findings",
  breakthroughs: "Breakthroughs",
  people: "People",
};

function Group({ title, count, children }: { title: string; count: number; children: React.ReactNode }) {
  if (count === 0) return null;
  return (
    <section className="mt-7" aria-label={title}>
      <h2 className="eyebrow border-b border-line pb-1.5">
        {title} <span className="ml-1 font-mono">{count}</span>
      </h2>
      <ul className="divide-rows">{children}</ul>
    </section>
  );
}

async function Results({ searchParams }: PageProps<"/search">) {
  const [params, viewer, headerList] = await Promise.all([searchParams, getViewer(), headers()]);
  const query = normalizeQuery(firstParam(params.q));
  const typeParam = firstParam(params.type);
  const type = SEARCH_TYPES.includes(typeParam as SearchType) ? (typeParam as SearchType) : null;
  if (!query) {
    return <p className="hint mt-6">Search questions, findings, breakthroughs, people and categories.</p>;
  }

  let results: SearchResults;
  try {
    const address = headerList.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    await enforceRateLimit("search", viewer ? `u:${viewer.userId}` : `ip:${address}`);
    results = await searchEverything(query);
  } catch (error) {
    if (error instanceof DomainError && error.code === "rate_limited") {
      return <EmptyState className="mt-6" title="Too many searches">Please wait a moment and try again.</EmptyState>;
    }
    throw error;
  }

  const counts: Record<SearchType, number> = {
    questions: results.questions.length,
    findings: results.findings.length,
    breakthroughs: results.breakthroughs.length,
    people: results.people.length,
  };
  const total = counts.questions + counts.findings + counts.breakthroughs + counts.people + results.categories.length;
  const show = (candidate: SearchType) => !type || type === candidate;

  if (total === 0) {
    return (
      <EmptyState
        className="mt-6"
        title={`Nothing found for "${query}"`}
        action={
          <Link href="/pose" className="btn btn-primary">
            Pose it as a question
          </Link>
        }
      >
        Try fewer or different words. If nobody has asked this yet, you can.
      </EmptyState>
    );
  }

  return (
    <div data-testid="search-results">
      <nav aria-label="Result types" className="mt-4 flex flex-wrap gap-1.5">
        <Link href={withQuery("/search", { q: query })} className={`chip ${type ? "chip-neutral" : "chip-accent"}`} aria-current={type ? undefined : "page"}>
          All {total}
        </Link>
        {SEARCH_TYPES.filter((item) => counts[item] > 0).map((item) => (
          <Link key={item} href={withQuery("/search", { q: query, type: item })} className={`chip ${type === item ? "chip-accent" : "chip-neutral"}`} aria-current={type === item ? "page" : undefined}>
            {TYPE_LABELS[item]} {counts[item]}
          </Link>
        ))}
      </nav>

      {!type && results.categories.length > 0 ? (
        <p className="mt-5 text-[13.5px]">
          <span className="text-muted">Categories: </span>
          {results.categories.map((category, index) => (
            <span key={category.slug}>
              {index > 0 ? ", " : ""}
              <Link href={`/c/${category.slug}`} className="link">
                {category.name}
              </Link>
            </span>
          ))}
        </p>
      ) : null}

      {show("questions") ? (
        <Group title="Questions" count={counts.questions}>
          {results.questions.map((hit) => (
            <li key={hit.number} className="py-3" data-testid="search-question">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="meta">{questionId(hit.number)}</span>
                <Link href={`/c/${hit.category.slug}`} className="meta link-quiet">
                  {hit.category.name}
                </Link>
                <ResearchStatusChip status={hit.researchStatus} />
              </div>
              <Link href={campaignPath(hit)} className="mt-0.5 block text-[15.5px] font-medium leading-snug hover:underline">
                {hit.title}
              </Link>
              <p className="mt-0.5 line-clamp-2 text-[13.5px] text-ink-soft">{hit.excerpt}</p>
              <p className="meta mt-1">
                {pluralize(hit.upvoteCount, "upvote")} · {pluralize(hit.findingCount, "finding")}
              </p>
            </li>
          ))}
        </Group>
      ) : null}

      {show("breakthroughs") ? (
        <Group title="Breakthroughs" count={counts.breakthroughs}>
          {results.breakthroughs.map((hit) => (
            <li key={hit.slug} className="py-3">
              <Link href={`/breakthroughs/${hit.slug}`} className="block text-[15.5px] font-medium leading-snug hover:underline">
                {hit.headline}
              </Link>
              <p className="mt-0.5 line-clamp-2 text-[13.5px] text-ink-soft">{hit.excerpt}</p>
              <p className="meta mt-1">
                {questionId(hit.campaign.number)} {hit.campaign.title}
              </p>
            </li>
          ))}
        </Group>
      ) : null}

      {show("findings") ? (
        <Group title="Findings" count={counts.findings}>
          {results.findings.map((hit) => (
            <li key={`${hit.campaign.number}-${hit.number}`} className="py-3">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="meta">{findingId(hit.number)}</span>
                <FindingStatusChip status={hit.status} short />
                {hit.isSimulated ? <SimTag /> : null}
              </div>
              <Link href={`${campaignPath(hit.campaign)}/findings/${hit.number}`} className="mt-0.5 block text-[14.5px] font-medium leading-snug hover:underline">
                {hit.title}
              </Link>
              <p className="mt-0.5 line-clamp-2 text-[13.5px] text-ink-soft">{hit.excerpt}</p>
              <p className="meta mt-1">
                in {questionId(hit.campaign.number)} {hit.campaign.title}
              </p>
            </li>
          ))}
        </Group>
      ) : null}

      {show("people") ? (
        <Group title="People" count={counts.people}>
          {results.people.map((hit) => (
            <li key={hit.username} className="flex items-center gap-2 py-2.5">
              <Link href={`/u/${hit.username}`} className="text-[14.5px] font-medium hover:underline">
                {hit.name}
              </Link>
              <span className="meta">@{hit.username}</span>
              {hit.isDemo ? <SimTag /> : null}
            </li>
          ))}
        </Group>
      ) : null}
    </div>
  );
}

async function SearchBox({ searchParams }: { searchParams: PageProps<"/search">["searchParams"] }) {
  const params = await searchParams;
  const query = normalizeQuery(firstParam(params.q));
  return (
    <form action="/search" method="get" role="search" className="relative">
      <label htmlFor="search-q" className="sr-only">
        Search
      </label>
      <SearchIcon className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
      <input
        id="search-q"
        type="search"
        name="q"
        defaultValue={query}
        maxLength={MAX_QUERY_LENGTH}
        placeholder="Search questions, findings, people"
        className="input h-11 pl-9 text-[15px]"
        autoFocus={!query}
      />
    </form>
  );
}

export default function SearchPage(props: PageProps<"/search">) {
  return (
    <div className="container-page max-w-[820px] py-8">
      <h1 className="sr-only">Search</h1>
      <Suspense fallback={<div className="input h-11" />}>
        <SearchBox searchParams={props.searchParams} />
      </Suspense>
      <Suspense fallback={<div className="mt-6"><ListSkeleton rows={6} /></div>}>
        <Results {...props} />
      </Suspense>
    </div>
  );
}
