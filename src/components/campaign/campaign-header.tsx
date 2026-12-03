import Link from "next/link";
import type { Viewer } from "@/auth/session";
import { VoteButton } from "@/components/feed/vote-button";
import { CampaignStatusChip, ResearchStatusChip } from "@/components/ui/status";
import type { CampaignDetail } from "@/domain/campaigns/campaigns";
import { formatDate, questionId } from "@/lib/format";
import { FollowButton } from "./follow-button";
import { ReportButton } from "./report-dialog";
import { ShareMenu } from "./share-menu";

export function CampaignHeader({
  campaign,
  viewer,
  basePath,
  canManage,
}: {
  campaign: CampaignDetail;
  viewer: Viewer | null;
  basePath: string;
  canManage: boolean;
}) {
  return (
    <header className="pb-5">
      <div className="meta flex flex-wrap items-center gap-x-2 gap-y-1">
        <span>{questionId(campaign.number)}</span>
        <span aria-hidden="true" className="text-line-strong">
          /
        </span>
        <Link href={`/c/${campaign.category.slug}`} className="link-quiet">
          {campaign.category.name}
        </Link>
        <ResearchStatusChip status={campaign.researchStatus} />
        <CampaignStatusChip status={campaign.status} />
      </div>
      {/* Keyed by title: after an edit the heading is replaced, not patched over a prefetched copy. */}
      <h1 key={campaign.title} className="mt-2 max-w-4xl text-[26px] font-semibold leading-[1.16] tracking-[-0.018em] sm:text-[32px]" data-testid="campaign-title">
        {campaign.title}
      </h1>
      <p className="mt-2 text-[13px] text-muted">
        Posed by{" "}
        {campaign.owner.username ? (
          <Link href={`/u/${campaign.owner.username}`} className="text-ink-soft hover:underline">
            {campaign.owner.name}
          </Link>
        ) : (
          <span className="text-ink-soft">{campaign.owner.name}</span>
        )}{" "}
        on <time dateTime={campaign.publishedAt}>{formatDate(campaign.publishedAt)}</time>
        {campaign.editedAt ? <span title={`Edited ${formatDate(campaign.editedAt)}`}> · edited</span> : null}
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <VoteButton
          variant="page"
          campaignId={campaign.id}
          title={campaign.title}
          voted={campaign.viewer.hasVoted}
          count={campaign.stats.upvotes}
          signedIn={!!viewer}
          returnTo={basePath}
        />
        <FollowButton
          campaignId={campaign.id}
          following={campaign.viewer.isFollowing}
          count={campaign.stats.followers}
          signedIn={!!viewer}
          returnTo={basePath}
        />
        <ShareMenu path={basePath} title={campaign.title} />
        <div className="ml-auto flex items-center gap-1">
          {campaign.viewer.canEdit ? (
            <Link href={`${basePath}/edit`} className="btn btn-ghost btn-sm">
              Edit
            </Link>
          ) : null}
          {canManage ? (
            <Link href={`${basePath}/manage`} className="btn btn-ghost btn-sm">
              Manage research
            </Link>
          ) : null}
          <ReportButton subjectType="campaign" subjectId={campaign.id} signedIn={!!viewer} returnTo={basePath} />
        </div>
      </div>
    </header>
  );
}
