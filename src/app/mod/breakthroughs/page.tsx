import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BreakthroughStatus } from "@/components/breakthrough/breakthrough-row";
import { EmptyState, ListSkeleton } from "@/components/ui/empty";
import { SimTag } from "@/components/ui/status";
import { listBreakthroughs } from "@/domain/breakthroughs/breakthroughs";
import { questionId } from "@/lib/format";
import { requireModeratorViewer } from "../guard";

export const metadata: Metadata = { title: "Breakthroughs" };

async function Content() {
  await requireModeratorViewer("/mod/breakthroughs");
  const items = await listBreakthroughs({ includeDrafts: true, limit: 200 });
  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <p className="hint max-w-xl">
          A breakthrough is the public write-up of a verified result. It can cite only verified findings, and every later edit, dispute or
          retraction is recorded in its public history.
        </p>
        <form action="/mod/breakthroughs/new" method="get" className="flex gap-2">
          <label htmlFor="bt-q" className="sr-only">
            Question number
          </label>
          <input id="bt-q" name="q" className="input w-40" placeholder="Q-number" inputMode="numeric" required />
          <button type="submit" className="btn btn-primary shrink-0">
            New breakthrough
          </button>
        </form>
      </div>
      {items.length === 0 ? (
        <EmptyState className="mt-5" title="No breakthroughs or drafts">Start one from a question that has at least one verified finding.</EmptyState>
      ) : (
        <ul className="divide-rows mt-3">
          {items.map((item) => (
            <li key={item.id} className="py-3">
              <div className="flex flex-wrap items-center gap-2">
                <BreakthroughStatus status={item.status} />
                {item.isSimulated ? <SimTag /> : null}
                <span className="meta">
                  {questionId(item.campaign.number)} {item.campaign.title}
                </span>
              </div>
              <Link href={`/mod/breakthroughs/${item.id}`} className="mt-0.5 block text-[15px] font-medium hover:underline">
                {item.headline}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

export default function ModBreakthroughsPage() {
  return (
    <Suspense fallback={<ListSkeleton rows={4} />}>
      <Content />
    </Suspense>
  );
}
