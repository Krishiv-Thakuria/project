import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { signInPath } from "@/auth/session";
import { PoseForm } from "@/components/pose/pose-form";
import { ListSkeleton } from "@/components/ui/empty";
import { getCampaignForEdit, listCategories } from "@/domain/campaigns/campaigns";
import { questionId } from "@/lib/format";
import { loadCampaign } from "../load";

type Props = PageProps<"/q/[number]/[slug]/edit">;

export const metadata: Metadata = { title: "Edit question", robots: { index: false } };

async function Content({ params }: Props) {
  const { number, slug } = await params;
  const { campaign, viewer, basePath } = await loadCampaign(number, slug, "/edit");
  if (!viewer) redirect(signInPath(`${basePath}/edit`));
  // The server decides who may edit; the form is never rendered for anyone else.
  if (!campaign.viewer.canEdit) notFound();
  const [editable, categories] = await Promise.all([getCampaignForEdit(viewer, campaign.number), listCategories()]);
  if (!editable) notFound();

  return (
    <div className="container-page max-w-[760px] py-8">
      <Link href={basePath} className="meta link-quiet">
        ← {questionId(campaign.number)}
      </Link>
      <h1 className="mb-1 mt-2 text-[20px] font-semibold tracking-[-0.01em]">Edit question</h1>
      <p className="hint mb-6">Changes are public immediately and every revision is kept. Research already done stays attached.</p>
      <PoseForm
        mode="edit"
        signedIn
        categories={categories.map((category) => ({ slug: category.slug, name: category.name, description: category.description }))}
        initial={{
          title: editable.title,
          description: editable.description,
          categorySlug: editable.categorySlug,
          whyItMatters: editable.whyItMatters,
          knownSoFar: editable.knownSoFar,
          previousAttempts: editable.previousAttempts,
          suggestedApproaches: editable.suggestedApproaches,
          successCriteria: editable.successCriteria,
          sources: editable.sources.map((source) => ({ url: source.url, title: source.title ?? "" })),
          goalResearchHours: editable.goalResearchHours,
        }}
        campaign={{ id: campaign.id, path: basePath }}
      />
    </div>
  );
}

export default function EditPage(props: Props) {
  return (
    <Suspense fallback={<div className="container-page max-w-[760px] py-8"><ListSkeleton rows={4} /></div>}>
      <Content {...props} />
    </Suspense>
  );
}
