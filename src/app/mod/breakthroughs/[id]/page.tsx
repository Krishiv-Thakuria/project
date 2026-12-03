import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BreakthroughStatus } from "@/components/breakthrough/breakthrough-row";
import { BreakthroughEditor } from "@/components/mod/breakthrough-editor";
import { ListSkeleton } from "@/components/ui/empty";
import { getBreakthroughById, listVerifiedFindings } from "@/domain/breakthroughs/breakthroughs";
import { campaignPath, questionId } from "@/lib/format";
import { isUuid } from "@/lib/params";
import { requireModeratorViewer } from "../../guard";

export const metadata: Metadata = { title: "Edit breakthrough" };

type Props = PageProps<"/mod/breakthroughs/[id]">;

async function Content({ params }: Props) {
  const [{ id }, viewer] = await Promise.all([params, requireModeratorViewer("/mod/breakthroughs")]);
  const item = isUuid(id) ? await getBreakthroughById(id, viewer) : null;
  if (!item) notFound();
  const verified = await listVerifiedFindings(item.campaignId);
  return (
    <div className="max-w-[760px]">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-[20px] font-semibold tracking-[-0.01em]">{item.status === "draft" ? "Breakthrough draft" : "Edit breakthrough"}</h1>
        <BreakthroughStatus status={item.status} />
      </div>
      <p className="mb-6 mt-1 text-[14px] text-muted">
        For{" "}
        <Link href={campaignPath(item.campaign)} className="link">
          {questionId(item.campaign.number)} {item.campaign.title}
        </Link>
        {item.status !== "draft" ? (
          <>
            {" · "}
            <Link href={`/breakthroughs/${item.slug}`} className="link">
              View public page
            </Link>
          </>
        ) : null}
      </p>
      <BreakthroughEditor
        key={`${item.id}-${item.status}-${item.updatedAt}`}
        campaignId={item.campaignId}
        breakthroughId={item.id}
        status={item.status}
        verifiedFindings={verified}
        initial={{
          headline: item.headline,
          explanation: item.explanation,
          whyItMatters: item.whyItMatters,
          evidenceSummary: item.evidenceSummary,
          verificationMethodology: item.verificationMethodology,
          findingNumbers: item.findings.map((finding) => finding.number),
          scholarlyCredits: item.scholarlyCredits.map((credit) => ({ username: credit.username, note: credit.note ?? "" })),
        }}
      />
    </div>
  );
}

export default function EditBreakthroughPage(props: Props) {
  return (
    <Suspense fallback={<ListSkeleton rows={5} />}>
      <Content {...props} />
    </Suspense>
  );
}
