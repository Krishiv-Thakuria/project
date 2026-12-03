import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { EmptyState, ListSkeleton } from "@/components/ui/empty";
import { Chip, FindingStatusChip, SimTag } from "@/components/ui/status";
import { listReviewQueue } from "@/domain/verification/verification";
import { campaignPath, findingId, questionId } from "@/lib/format";
import { requireModeratorViewer } from "../guard";

export const metadata: Metadata = { title: "Finding review" };

async function Content() {
  const viewer = await requireModeratorViewer("/mod/findings");
  const queue = await listReviewQueue(viewer);
  if (queue.length === 0) {
    return <EmptyState title="Nothing waiting for review">Findings appear here once they are independently corroborated, disputed or challenged.</EmptyState>;
  }
  return (
    <>
      <p className="hint max-w-2xl">
        A finding can be marked verified only by a moderator who is not its author, using a method its field accepts, after the required number of
        independent corroborations. Open a finding to read the evidence and record a decision.
      </p>
      <ul className="divide-rows mt-2">
        {queue.map((item) => (
          <li key={item.findingId} className="py-3" data-testid="review-queue-row">
            <div className="flex flex-wrap items-center gap-2">
              <span className="meta">{findingId(item.number)}</span>
              <FindingStatusChip status={item.status} short />
              {item.challenged ? <Chip tone="caution">Challenged</Chip> : null}
              {item.isSimulated ? <SimTag /> : null}
              <span className="meta">
                {item.corroborations} corroborating · {item.refutations} refuting · {item.campaign.categoryName}
              </span>
            </div>
            <Link href={`${campaignPath(item.campaign)}/findings/${item.number}`} className="mt-0.5 block text-[14.5px] font-medium leading-snug hover:underline">
              {item.title}
            </Link>
            <p className="meta">
              in {questionId(item.campaign.number)} {item.campaign.title}
            </p>
          </li>
        ))}
      </ul>
    </>
  );
}

export default function ModFindingsPage() {
  return (
    <Suspense fallback={<ListSkeleton rows={5} />}>
      <Content />
    </Suspense>
  );
}
