import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ReportControls } from "@/components/mod/mod-controls";
import { EmptyState, ListSkeleton } from "@/components/ui/empty";
import { RelativeTime } from "@/components/ui/relative-time";
import { Chip } from "@/components/ui/status";
import { listReports, REPORT_REASON_LABELS } from "@/domain/moderation/moderation";
import { firstParam } from "@/lib/params";
import { requireModeratorViewer } from "./guard";

export const metadata: Metadata = { title: "Reports" };

const STATUSES = ["open", "actioned", "dismissed"] as const;

async function Content({ searchParams }: PageProps<"/mod">) {
  const [params, viewer] = await Promise.all([searchParams, requireModeratorViewer("/mod")]);
  const statusParam = firstParam(params.status);
  const status = STATUSES.find((item) => item === statusParam) ?? "open";
  const reports = await listReports(viewer, status);
  return (
    <>
      <nav aria-label="Report status" className="flex gap-1.5">
        {STATUSES.map((item) => (
          <Link key={item} href={item === "open" ? "/mod" : `/mod?status=${item}`} className={`chip ${item === status ? "chip-accent" : "chip-neutral"}`} aria-current={item === status ? "page" : undefined}>
            {item[0]!.toUpperCase() + item.slice(1)}
          </Link>
        ))}
      </nav>
      {reports.length === 0 ? (
        <EmptyState className="mt-5" title={status === "open" ? "No open reports" : "Nothing here"}>
          Reports from the community about questions, findings and people appear here.
        </EmptyState>
      ) : (
        <ul className="divide-rows mt-2">
          {reports.map((report) => (
            <li key={report.id} className="py-4" data-testid="report-row">
              <div className="flex flex-wrap items-center gap-2">
                <Chip tone="caution">{REPORT_REASON_LABELS[report.reason]}</Chip>
                <span className="meta">
                  {report.subjectType} · reported by {report.reporter} · <RelativeTime date={report.createdAt} suffix=" ago" />
                  {report.duplicates > 0 ? ` · ${report.duplicates} more about the same item` : ""}
                </span>
              </div>
              <p className="mt-1 text-[14.5px] font-medium">
                {report.subjectUrl ? (
                  <Link href={report.subjectUrl} className="hover:underline">
                    {report.subjectLabel}
                  </Link>
                ) : (
                  report.subjectLabel
                )}
              </p>
              {report.details ? <p className="mt-1 whitespace-pre-wrap text-[13.5px] text-ink-soft">{report.details}</p> : null}
              {report.status === "open" ? (
                <div className="max-w-xl">
                  <p className="hint mt-2">
                    Act on the item itself first (suspend a question under Questions, or remove a finding from its page), then resolve the report.
                  </p>
                  <ReportControls reportId={report.id} />
                </div>
              ) : (
                <p className="meta mt-1.5">
                  {report.status}
                  {report.resolutionNote ? `: ${report.resolutionNote}` : ""}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

export default function ModReportsPage(props: PageProps<"/mod">) {
  return (
    <Suspense fallback={<ListSkeleton rows={4} />}>
      <Content {...props} />
    </Suspense>
  );
}
