import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { requireViewer } from "@/auth/session";
import { DeleteDraftButton } from "@/components/pose/delete-draft";
import { EmptyState, ListSkeleton, PageHeader } from "@/components/ui/empty";
import { RelativeTime } from "@/components/ui/relative-time";
import { listDrafts } from "@/domain/campaigns/campaigns";

export const metadata: Metadata = { title: "Your drafts", robots: { index: false } };

async function Content() {
  const viewer = await requireViewer("/pose/drafts");
  const drafts = await listDrafts(viewer);
  if (drafts.length === 0) {
    return (
      <EmptyState className="mt-6" title="No drafts" action={<Link href="/pose" className="btn btn-primary">Pose a question</Link>}>
        Questions you start writing are saved here automatically until you publish them.
      </EmptyState>
    );
  }
  return (
    <ul className="divide-rows mt-2">
      {drafts.map((draft) => (
        <li key={draft.id} className="flex items-center gap-3 py-3">
          <div className="min-w-0 flex-1">
            <Link href={`/pose?draft=${draft.id}`} className="text-[15px] font-medium hover:underline">
              {draft.title || "Untitled question"}
            </Link>
            <p className="meta">
              edited <RelativeTime date={draft.updatedAt.toISOString()} suffix=" ago" />
            </p>
          </div>
          <DeleteDraftButton draftId={draft.id} />
        </li>
      ))}
    </ul>
  );
}

export default function DraftsPage() {
  return (
    <div className="container-page max-w-[760px] py-8">
      <PageHeader title="Your drafts" description="Private until you publish. Only you can see these." />
      <Suspense fallback={<ListSkeleton rows={3} />}>
        <Content />
      </Suspense>
    </div>
  );
}
