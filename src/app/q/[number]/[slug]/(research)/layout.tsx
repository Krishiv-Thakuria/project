import Link from "next/link";
import { Suspense } from "react";
import { canManageTasks } from "@/auth/policies";
import { CampaignHeader } from "@/components/campaign/campaign-header";
import { CampaignTabs } from "@/components/campaign/campaign-tabs";
import { CampaignStats, contributeHref, ContributePanel } from "@/components/campaign/contribute-panel";
import { LiveActivityProvider } from "@/components/campaign/live";
import { ListSkeleton, Skeleton } from "@/components/ui/empty";
import { brand } from "@/config/brand";
import { latestEventId } from "@/domain/activity/events";
import { findOpenContribution } from "@/domain/contributions/contributions";
import { loadCampaign } from "../load";

function CampaignSkeleton() {
  return (
    <div className="container-page pt-6" role="status" aria-busy="true" aria-label="Loading question">
      <Skeleton className="h-3 w-40" />
      <Skeleton className="mt-3 h-8 w-[70%]" />
      <Skeleton className="mt-3 h-3 w-56" />
      <Skeleton className="mt-5 h-8 w-72" />
      <div className="mt-8 grid gap-12 lg:grid-cols-[minmax(0,1fr)_300px]">
        <ListSkeleton rows={6} />
        <Skeleton className="hidden h-72 lg:block" />
      </div>
    </div>
  );
}

async function CampaignFrame({
  params,
  children,
}: {
  params: Promise<{ number: string; slug: string }>;
  children: React.ReactNode;
}) {
  const { number, slug } = await params;
  const { campaign, viewer, basePath } = await loadCampaign(number, slug);
  const [cursor, open] = await Promise.all([
    latestEventId(campaign.id),
    viewer ? findOpenContribution(viewer.userId, campaign.id) : null,
  ]);
  const canManage = canManageTasks(viewer, campaign);
  const accepting = campaign.status === "published";

  return (
    <LiveActivityProvider campaignId={campaign.id} cursor={cursor}>
      <div className="container-page pb-24 pt-6 lg:pb-0">
        <CampaignHeader campaign={campaign} viewer={viewer} basePath={basePath} canManage={canManage} />
        <div className="grid gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,1fr)_300px]">
          <div className="min-w-0">
            <details className="well mb-4 px-3 py-2 lg:hidden">
              <summary className="flex items-center justify-between text-[13px] font-medium">
                <span>
                  {campaign.stats.contributors} contributors · {campaign.stats.findings} findings ·{" "}
                  {campaign.stats.verifiedFindings} verified
                </span>
                <span className="meta">Details</span>
              </summary>
              <div className="pt-2">
                <CampaignStats campaign={campaign} />
              </div>
            </details>
            <CampaignTabs
              basePath={basePath}
              tabs={[
                { key: "overview", label: "Overview" },
                { key: "activity", label: "Activity" },
                { key: "findings", label: "Findings", count: campaign.stats.findings },
                { key: "tasks", label: "Tasks" },
                { key: "contributors", label: "Contributors", count: campaign.stats.contributors },
              ]}
            />
            <div className="pt-5">
              <Suspense fallback={<ListSkeleton rows={6} />}>{children}</Suspense>
            </div>
          </div>
          <aside className="hidden lg:block" aria-label="Contribute">
            <div className="sticky top-16">
              <ContributePanel campaign={campaign} basePath={basePath} openContributionId={open?.id ?? null} />
            </div>
          </aside>
        </div>
      </div>

      {accepting ? (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line-strong bg-paper/95 px-4 py-2.5 backdrop-blur-sm lg:hidden">
          <div className="mx-auto flex max-w-xl items-center gap-3">
            <p className="min-w-0 flex-1 text-[12.5px] leading-tight text-ink-soft">{brand.contributeTagline}</p>
            <Link href={contributeHref(basePath, open?.id ?? null)} className="btn btn-primary btn-lg shrink-0" data-testid="contribute-cta-mobile">
              {open ? "Your contribution" : brand.contributeCta}
            </Link>
          </div>
        </div>
      ) : null}
    </LiveActivityProvider>
  );
}

export default function CampaignLayout({ children, params }: LayoutProps<"/q/[number]/[slug]">) {
  return (
    <Suspense fallback={<CampaignSkeleton />}>
      <CampaignFrame params={params}>{children}</CampaignFrame>
    </Suspense>
  );
}
