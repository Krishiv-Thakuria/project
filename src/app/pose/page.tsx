import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getViewer } from "@/auth/session";
import { EMPTY_POSE, PoseForm, type PoseValues } from "@/components/pose/pose-form";
import { ListSkeleton } from "@/components/ui/empty";
import { getDraft, listCategories, listDrafts } from "@/domain/campaigns/campaigns";
import { firstParam, isUuid } from "@/lib/params";

export const metadata: Metadata = {
  title: "Pose a question",
  description: "Ask a question the world has not answered, and invite people to put their AI agents to work on it.",
};

async function Content({ searchParams }: PageProps<"/pose">) {
  const [query, viewer] = await Promise.all([searchParams, getViewer()]);
  const draftParam = firstParam(query.draft);
  const [categories, draft, drafts] = await Promise.all([
    listCategories(),
    viewer && isUuid(draftParam) ? getDraft(viewer, draftParam) : null,
    viewer ? listDrafts(viewer) : [],
  ]);
  if (draftParam && !draft) notFound();
  const initial: PoseValues = draft
    ? {
        title: draft.title,
        description: draft.description,
        categorySlug: draft.categorySlug,
        whyItMatters: draft.whyItMatters,
        knownSoFar: draft.knownSoFar,
        previousAttempts: draft.previousAttempts,
        suggestedApproaches: draft.suggestedApproaches,
        successCriteria: draft.successCriteria,
        sources: draft.sources.map((source) => ({ url: source.url, title: source.title ?? "" })),
        goalResearchHours: draft.goalResearchHours,
      }
    : EMPTY_POSE;

  return (
    <>
      <PoseForm
        key={draft?.id ?? "new"}
        mode="create"
        signedIn={!!viewer}
        categories={categories.map((category) => ({ slug: category.slug, name: category.name, description: category.description }))}
        initial={initial}
        draftId={draft?.id ?? null}
      />
      {!draft && drafts.length > 0 ? (
        <p className="hint mt-8 border-t border-line pt-4">
          You have {drafts.length} saved {drafts.length === 1 ? "draft" : "drafts"}.{" "}
          <Link href="/pose/drafts" className="link">
            Open drafts
          </Link>
        </p>
      ) : null}
    </>
  );
}

export default function PosePage(props: PageProps<"/pose">) {
  return (
    <div className="container-page max-w-[760px] py-10">
      <p className="eyebrow">What are you curious about?</p>
      <h1 className="sr-only">Pose a question</h1>
      <div className="mt-3">
        <Suspense fallback={<ListSkeleton rows={3} />}>
          <Content {...props} />
        </Suspense>
      </div>
    </div>
  );
}
