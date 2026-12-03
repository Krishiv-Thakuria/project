import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { EmptyState, ListSkeleton } from "@/components/ui/empty";
import { listModerationLog, MODERATION_ACTION_LABELS } from "@/domain/moderation/moderation";
import { campaignPath, formatDateTime, questionId } from "@/lib/format";
import { positiveInt } from "@/lib/params";
import { requireModeratorViewer } from "../guard";

export const metadata: Metadata = { title: "Audit log" };

const PAGE_SIZE = 50;

async function Content({ searchParams }: PageProps<"/mod/log">) {
  const [params, viewer] = await Promise.all([searchParams, requireModeratorViewer("/mod/log")]);
  const page = positiveInt(params.p, 500) ?? 1;
  const entries = await listModerationLog(viewer, { limit: PAGE_SIZE + 1, offset: (page - 1) * PAGE_SIZE });
  if (entries.length === 0) return <EmptyState title="No moderation actions recorded">Every moderation decision is recorded here with its reason.</EmptyState>;
  return (
    <>
      <p className="hint">Append-only. Entries cannot be edited or deleted.</p>
      <ul className="divide-rows mt-1">
        {entries.slice(0, PAGE_SIZE).map((entry) => (
          <li key={entry.id} className="py-2.5 text-[13.5px]" data-testid="log-row">
            <span className="meta mr-2">{formatDateTime(entry.createdAt)}</span>
            <span className="font-medium">{MODERATION_ACTION_LABELS[entry.action] ?? entry.action}</span> by {entry.moderator}
            {entry.campaign ? (
              <>
                {" "}
                on{" "}
                <Link href={campaignPath(entry.campaign)} className="link">
                  {questionId(entry.campaign.number)}
                </Link>
              </>
            ) : null}
            <p className="text-ink-soft">{entry.reason}</p>
          </li>
        ))}
      </ul>
      <nav aria-label="Pagination" className="mt-3 flex justify-between text-[13.5px]">
        {page > 1 ? (
          <Link className="link" href={page > 2 ? `/mod/log?p=${page - 1}` : "/mod/log"}>
            ← Newer
          </Link>
        ) : (
          <span />
        )}
        {entries.length > PAGE_SIZE ? (
          <Link className="link" href={`/mod/log?p=${page + 1}`}>
            Older →
          </Link>
        ) : null}
      </nav>
    </>
  );
}

export default function ModLogPage(props: PageProps<"/mod/log">) {
  return (
    <Suspense fallback={<ListSkeleton rows={6} />}>
      <Content {...props} />
    </Suspense>
  );
}
