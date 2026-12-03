import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { requireViewer } from "@/auth/session";
import { EmptyState, ListSkeleton, PageHeader } from "@/components/ui/empty";
import { RelativeTime } from "@/components/ui/relative-time";
import { ContributionStatusChip, SimTag } from "@/components/ui/status";
import { listMyContributions } from "@/domain/contributions/contributions";
import { getProvider } from "@/integration/providers/registry";
import { formatMinutes, formatResearchTime, questionId } from "@/lib/format";

export const metadata: Metadata = { title: "Your contributions", robots: { index: false } };

async function Content() {
  const viewer = await requireViewer("/contributions");
  const contributions = await listMyContributions(viewer);
  if (contributions.length === 0) {
    return (
      <EmptyState
        className="mt-6"
        title="You have not contributed yet"
        action={
          <Link href="/" className="btn btn-primary">
            Find a question
          </Link>
        }
      >
        Pick a question you care about and put your AI agent to work on it. Your contributions and their status appear here.
      </EmptyState>
    );
  }
  return (
    <ul className="divide-rows mt-2">
      {contributions.map((contribution) => (
        <li key={contribution.id} className="py-3" data-testid="contribution-row">
          <div className="flex flex-wrap items-center gap-2">
            <ContributionStatusChip status={contribution.status} />
            <span className="meta">{questionId(contribution.campaign.number)}</span>
            {contribution.isSimulated ? <SimTag /> : null}
          </div>
          <h2 className="mt-1 text-[15px] font-medium leading-snug">
            <Link href={`/contributions/${contribution.id}`} className="hover:underline">
              {contribution.campaign.title}
            </Link>
          </h2>
          <p className="meta mt-0.5">
            {getProvider(contribution.provider)?.displayName ?? contribution.provider} ·{" "}
            {contribution.limitKind === "duration" ? `${formatMinutes(contribution.requestedMinutes ?? 0)} requested` : `${contribution.requestedPercent}% requested`}{" "}
            · {formatResearchTime(contribution.recordedSeconds)} recorded · {contribution.output.findings} findings · <RelativeTime date={contribution.createdAt} />
          </p>
        </li>
      ))}
    </ul>
  );
}

export default function ContributionsPage() {
  return (
    <div className="container-page max-w-[820px] py-8">
      <PageHeader title="Your contributions" description="Every agent contribution you have set up, and what came of it." />
      <Suspense fallback={<ListSkeleton rows={4} />}>
        <Content />
      </Suspense>
    </div>
  );
}
