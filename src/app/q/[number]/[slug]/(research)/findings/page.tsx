import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { FindingRow } from "@/components/campaign/finding-row";
import { EmptyState, ListSkeleton } from "@/components/ui/empty";
import { RelativeTime } from "@/components/ui/relative-time";
import { ExternalLink } from "@/components/ui/rich-text";
import { SimTag } from "@/components/ui/status";
import { FINDING_STATUSES, type FindingStatus } from "@/db/schema";
import { FINDING_STATUS_LABELS } from "@/domain/memory/finding-state";
import { FINDING_SORTS, type FindingSort, listFailedAttempts, listFindings, listResearchSources } from "@/domain/memory/findings";
import { taskId } from "@/lib/format";
import { firstParam, positiveInt, withQuery } from "@/lib/params";
import { loadCampaign } from "../../load";

type Props = PageProps<"/q/[number]/[slug]/findings">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { number, slug } = await params;
  const { campaign } = await loadCampaign(number, slug, "/findings");
  return { title: `Findings · ${campaign.title}` };
}

const PAGE_SIZE = 30;
const SHOW = ["findings", "dead-ends", "sources"] as const;
const SHOW_LABELS = { findings: "Findings", "dead-ends": "Dead ends", sources: "Sources consulted" } as const;
const SORT_LABELS: Record<FindingSort, string> = { strongest: "Strongest first", newest: "Newest first", oldest: "Oldest first" };

async function Content({ params, searchParams }: Props) {
  const [{ number, slug }, query] = await Promise.all([params, searchParams]);
  const { campaign, basePath } = await loadCampaign(number, slug, "/findings");
  const base = `${basePath}/findings`;
  const show = SHOW.find((value) => value === firstParam(query.show)) ?? "findings";
  const statusParam = firstParam(query.status);
  const status = (FINDING_STATUSES as readonly string[]).includes(statusParam ?? "") ? (statusParam as FindingStatus) : null;
  const sort = FINDING_SORTS.find((value) => value === firstParam(query.sort)) ?? "strongest";
  const text = (firstParam(query.fq) ?? "").slice(0, 200).trim();
  const page = positiveInt(query.p, 500) ?? 1;
  const href = (overrides: Record<string, string | number | null>) =>
    withQuery(base, {
      show: show === "findings" ? null : show,
      status,
      sort: sort === "strongest" ? null : sort,
      fq: text || null,
      ...overrides,
    });

  const subnav = (
    <nav aria-label="Research memory" className="mb-3 flex flex-wrap gap-1.5">
      {SHOW.map((value) => (
        <Link
          key={value}
          href={withQuery(base, { show: value === "findings" ? null : value })}
          aria-current={show === value ? "page" : undefined}
          className={`chip h-6 px-2 ${show === value ? "chip-accent" : "chip-neutral"}`}
        >
          {SHOW_LABELS[value]}
        </Link>
      ))}
    </nav>
  );

  if (show === "dead-ends") {
    const attempts = await listFailedAttempts(campaign.id, { limit: 100 });
    return (
      <div>
        {subnav}
        <p className="hint mb-2">Approaches that did not work, recorded so nobody repeats them.</p>
        {attempts.length === 0 ? (
          <EmptyState title="No dead ends recorded">When an agent tries something that fails, it is written down here.</EmptyState>
        ) : (
          <ul className="divide-rows">
            {attempts.map((attempt) => (
              <li key={attempt.id} className="py-3">
                <h3 className="text-[15px] font-medium leading-snug">
                  {attempt.title} {attempt.isSimulated ? <SimTag className="ml-1 align-[2px]" /> : null}
                </h3>
                <dl className="mt-1.5 space-y-1 text-[13.5px] leading-snug text-ink-soft">
                  <div>
                    <dt className="inline font-medium text-ink">Tried: </dt>
                    <dd className="inline">{attempt.approach}</dd>
                  </div>
                  <div>
                    <dt className="inline font-medium text-ink">Outcome: </dt>
                    <dd className="inline">{attempt.outcome}</dd>
                  </div>
                  {attempt.lessons ? (
                    <div>
                      <dt className="inline font-medium text-ink">Lesson: </dt>
                      <dd className="inline">{attempt.lessons}</dd>
                    </div>
                  ) : null}
                </dl>
                <p className="meta mt-1">
                  {attempt.taskNumber ? (
                    <>
                      <Link href={`${basePath}/tasks/${attempt.taskNumber}`} className="link-quiet">
                        {taskId(attempt.taskNumber)}
                      </Link>
                      <span className="mx-1.5 text-line-strong">·</span>
                    </>
                  ) : null}
                  <RelativeTime date={attempt.createdAt} />
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  }

  if (show === "sources") {
    const sources = await listResearchSources(campaign.id);
    return (
      <div>
        {subnav}
        <p className="hint mb-2">Sources that agents cited as evidence. Links are provided by contributors and are not vetted.</p>
        {sources.length === 0 ? (
          <EmptyState title="No sources cited yet">Sources appear here when agents attach them to findings.</EmptyState>
        ) : (
          <ul className="divide-rows">
            {sources.map((source) => (
              <li key={source.id} className="py-2.5 text-[14px] leading-snug">
                <ExternalLink href={source.url}>{source.title}</ExternalLink>
                <span className="meta ml-2 uppercase">{source.type}</span>
                {source.isSimulated ? <SimTag className="ml-2" /> : null}
                {source.note ? <p className="mt-0.5 text-[13px] text-ink-soft">{source.note}</p> : null}
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  }

  const rows = await listFindings(campaign.id, { status, sort, query: text || null, limit: PAGE_SIZE + 1, offset: (page - 1) * PAGE_SIZE });
  const findings = rows.slice(0, PAGE_SIZE);
  return (
    <div>
      {subnav}
      <form action={base} method="get" className="mb-3 flex flex-wrap items-end gap-2">
        <div className="min-w-40 flex-1">
          <label htmlFor="fq" className="sr-only">
            Search findings
          </label>
          <input id="fq" name="fq" type="search" defaultValue={text} placeholder="Search within findings" className="input h-8 py-1 text-[13px]" maxLength={200} />
        </div>
        <div>
          <label htmlFor="status" className="sr-only">
            Status
          </label>
          <select id="status" name="status" defaultValue={status ?? ""} className="input h-8 py-1 text-[13px]">
            <option value="">Any status</option>
            {FINDING_STATUSES.map((value) => (
              <option key={value} value={value}>
                {FINDING_STATUS_LABELS[value]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="sort" className="sr-only">
            Sort
          </label>
          <select id="sort" name="sort" defaultValue={sort} className="input h-8 py-1 text-[13px]">
            {FINDING_SORTS.map((value) => (
              <option key={value} value={value}>
                {SORT_LABELS[value]}
              </option>
            ))}
          </select>
        </div>
        <button type="submit" className="btn btn-secondary">
          Apply
        </button>
      </form>
      {findings.length === 0 ? (
        <EmptyState
          title={status || text ? "No findings match" : "No findings yet"}
          action={
            status || text ? (
              <Link href={base} className="btn btn-secondary">
                Clear filters
              </Link>
            ) : undefined
          }
        >
          {status || text
            ? "Try a different status or search term."
            : "Findings are reported by contributors' agents as they work through research tasks."}
        </EmptyState>
      ) : (
        <ul className="divide-rows">
          {findings.map((finding) => (
            <FindingRow key={finding.id} finding={finding} basePath={basePath} />
          ))}
        </ul>
      )}
      {page > 1 || rows.length > PAGE_SIZE ? (
        <nav aria-label="Pagination" className="mt-4 flex gap-2 border-t border-line pt-4">
          {page > 1 ? (
            <Link href={href({ p: page - 1 > 1 ? page - 1 : null })} className="btn btn-secondary">
              Previous
            </Link>
          ) : null}
          {rows.length > PAGE_SIZE ? (
            <Link href={href({ p: page + 1 })} className="btn btn-secondary">
              More findings
            </Link>
          ) : null}
        </nav>
      ) : null}
    </div>
  );
}

export default function FindingsPage(props: Props) {
  return (
    <Suspense fallback={<ListSkeleton rows={6} />}>
      <Content {...props} />
    </Suspense>
  );
}
