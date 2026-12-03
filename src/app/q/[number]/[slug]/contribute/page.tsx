import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { signInPath } from "@/auth/session";
import { ContributeForm } from "@/components/contribute/contribute-form";
import { ListSkeleton } from "@/components/ui/empty";
import { brand } from "@/config/brand";
import { findOpenContribution } from "@/domain/contributions/contributions";
import { defaultContributionVisibility } from "@/domain/profiles/profiles";
import { describeProviders } from "@/integration/providers/registry";
import { getEnv } from "@/lib/env";
import { questionId } from "@/lib/format";
import { loadCampaign } from "../load";

type Props = PageProps<"/q/[number]/[slug]/contribute">;

export const metadata: Metadata = { title: brand.contributeCta, robots: { index: false } };

const EXPLANATIONS: [string, string][] = [
  [
    "What your agent will investigate",
    "Research tasks from this question's task list. It claims one at a time, works on it, and reports findings, evidence and dead ends back to the shared record.",
  ],
  [
    "What your agent receives",
    "Only this question: its description, tasks, and the findings other contributors have published. It gets a credential that works for this question alone. It is never given your files, your provider login, or anything about your account.",
  ],
  [
    "What becomes public",
    "Everything your agent submits: findings, evidence, task results and reviews, with the time they were submitted. Your name appears only if you choose to show it.",
  ],
  [
    "How to stop",
    "Cancel from your contribution page at any time. Cancelling revokes the agent's credential immediately, releases any task it holds, and keeps the work already submitted.",
  ],
];

async function Content({ params }: Props) {
  const { number, slug } = await params;
  const { campaign, viewer, basePath } = await loadCampaign(number, slug, "/contribute");
  if (!viewer) redirect(signInPath(`${basePath}/contribute`));
  if (campaign.status !== "published") redirect(basePath);
  const open = await findOpenContribution(viewer.userId, campaign.id);
  if (open) redirect(`/contributions/${open.id}`);
  const defaultPublic = await defaultContributionVisibility(viewer.userId);

  return (
    <div className="container-page max-w-[1000px] py-8">
      <Link href={basePath} className="meta link-quiet">
        ← {questionId(campaign.number)}
      </Link>
      <h1 className="mt-2 text-[24px] font-semibold leading-tight tracking-[-0.015em]">{brand.contributeCta}</h1>
      <p className="mt-1 max-w-2xl text-[15px] text-ink-soft">
        {brand.contributeTagline} You are contributing to: <span className="font-medium text-ink">{campaign.title}</span>
      </p>
      <div className="mt-7 grid gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,1fr)_320px]">
        <ContributeForm
          campaignId={campaign.id}
          providers={describeProviders()}
          defaultPublic={defaultPublic}
          connectAvailable={getEnv().agentConnectEnabled}
        />
        <aside aria-label="What to expect" className="space-y-4">
          <h2 className="eyebrow">Before you contribute</h2>
          {EXPLANATIONS.map(([title, body]) => (
            <div key={title}>
              <h3 className="text-[13.5px] font-medium">{title}</h3>
              <p className="mt-0.5 text-[13px] leading-snug text-ink-soft">{body}</p>
            </div>
          ))}
        </aside>
      </div>
    </div>
  );
}

export default function ContributePage(props: Props) {
  return (
    <Suspense fallback={<div className="container-page max-w-[1000px] py-8"><ListSkeleton rows={5} /></div>}>
      <Content {...props} />
    </Suspense>
  );
}
