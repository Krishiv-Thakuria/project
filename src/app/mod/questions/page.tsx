import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CampaignModerationControls } from "@/components/mod/mod-controls";
import { ListSkeleton } from "@/components/ui/empty";
import { CampaignStatusChip } from "@/components/ui/status";
import { getCampaignDetail } from "@/domain/campaigns/campaigns";
import { listRestrictedCampaigns } from "@/domain/moderation/moderation";
import { campaignPath, questionId } from "@/lib/format";
import { firstParam } from "@/lib/params";
import { requireModeratorViewer } from "../guard";

export const metadata: Metadata = { title: "Questions" };

async function Content({ searchParams }: PageProps<"/mod/questions">) {
  const [params, viewer] = await Promise.all([searchParams, requireModeratorViewer("/mod/questions")]);
  const raw = (firstParam(params.q) ?? "").replace(/^q-?/i, "").trim();
  const number = /^\d{1,9}$/.test(raw) ? Number(raw) : null;
  const [campaign, restricted] = await Promise.all([number ? getCampaignDetail(number, viewer) : null, listRestrictedCampaigns(viewer)]);

  return (
    <div className="space-y-8">
      <section>
        <h1 className="text-[16px] font-semibold">Moderate a question</h1>
        <form action="/mod/questions" method="get" className="mt-2 flex max-w-sm gap-2">
          <label htmlFor="mod-q" className="sr-only">
            Question number
          </label>
          <input id="mod-q" name="q" className="input" placeholder="Q-number, e.g. 12" defaultValue={raw} inputMode="numeric" />
          <button type="submit" className="btn btn-secondary shrink-0">
            Look up
          </button>
        </form>
        {raw && !campaign ? <p className="hint mt-2">No question with that number.</p> : null}
        {campaign ? (
          <div className="panel mt-3 max-w-xl p-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="meta">{questionId(campaign.number)}</span>
              <CampaignStatusChip status={campaign.status} />
            </div>
            <Link href={campaignPath(campaign)} className="mt-1 block text-[15px] font-medium hover:underline">
              {campaign.title}
            </Link>
            <p className="hint mb-3 mt-1">
              Suspending hides a question from everyone but its owner and moderators and stops its research. Removing hides it from its owner too.
              Neither deletes anything.
            </p>
            <CampaignModerationControls campaignId={campaign.id} status={campaign.status} />
          </div>
        ) : null}
      </section>
      <section>
        <h2 className="text-[16px] font-semibold">Suspended and removed</h2>
        {restricted.length === 0 ? (
          <p className="hint mt-1">No questions are currently suspended or removed.</p>
        ) : (
          <ul className="divide-rows mt-1">
            {restricted.map((item) => (
              <li key={item.id} className="flex flex-wrap items-center gap-2 py-2.5">
                <span className="meta">{item.number ? questionId(item.number) : "draft"}</span>
                <CampaignStatusChip status={item.status} />
                <Link href={`/mod/questions?q=${item.number}`} className="text-[14px] font-medium hover:underline">
                  {item.title}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

export default function ModQuestionsPage(props: PageProps<"/mod/questions">) {
  return (
    <Suspense fallback={<ListSkeleton rows={4} />}>
      <Content {...props} />
    </Suspense>
  );
}
