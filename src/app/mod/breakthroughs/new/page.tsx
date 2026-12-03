import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BreakthroughEditor } from "@/components/mod/breakthrough-editor";
import { EmptyState, ListSkeleton } from "@/components/ui/empty";
import { listVerifiedFindings } from "@/domain/breakthroughs/breakthroughs";
import { getCampaignDetail } from "@/domain/campaigns/campaigns";
import { campaignPath, questionId } from "@/lib/format";
import { firstParam } from "@/lib/params";
import { requireModeratorViewer } from "../../guard";

export const metadata: Metadata = { title: "New breakthrough" };

async function Content({ searchParams }: PageProps<"/mod/breakthroughs/new">) {
  const [params, viewer] = await Promise.all([searchParams, requireModeratorViewer("/mod/breakthroughs")]);
  const raw = (firstParam(params.q) ?? "").replace(/^q-?/i, "").trim();
  const campaign = /^\d{1,9}$/.test(raw) ? await getCampaignDetail(Number(raw), viewer) : null;
  if (!campaign) {
    return (
      <EmptyState title="Question not found" action={<Link href="/mod/breakthroughs" className="btn btn-secondary">Back</Link>}>
        Enter the number of a published question.
      </EmptyState>
    );
  }
  const verified = await listVerifiedFindings(campaign.id);
  return (
    <div className="max-w-[760px]">
      <h1 className="text-[20px] font-semibold tracking-[-0.01em]">New breakthrough</h1>
      <p className="mb-6 mt-1 text-[14px] text-muted">
        For{" "}
        <Link href={campaignPath(campaign)} className="link">
          {questionId(campaign.number)} {campaign.title}
        </Link>
      </p>
      <BreakthroughEditor
        campaignId={campaign.id}
        verifiedFindings={verified}
        initial={{ headline: "", explanation: "", whyItMatters: "", evidenceSummary: "", verificationMethodology: "", findingNumbers: [], scholarlyCredits: [] }}
      />
    </div>
  );
}

export default function NewBreakthroughPage(props: PageProps<"/mod/breakthroughs/new">) {
  return (
    <Suspense fallback={<ListSkeleton rows={5} />}>
      <Content {...props} />
    </Suspense>
  );
}
