import Link from "next/link";
import { RelativeTime } from "@/components/ui/relative-time";
import { LiveDot, SimTag } from "@/components/ui/status";
import type { FeedItem } from "@/domain/feed/feed";
import { campaignPath, formatResearchTime, questionId } from "@/lib/format";
import { VoteButton } from "./vote-button";

function Sep() {
  return (
    <span aria-hidden="true" className="mx-1.5 text-line-strong">
      ·
    </span>
  );
}

/** One question in a feed: rank, upvote, title, and a line of research facts. */
export function FeedRow({
  item,
  rank,
  signedIn,
  returnTo,
}: {
  item: FeedItem;
  rank?: number;
  signedIn: boolean;
  returnTo: string;
}) {
  const href = campaignPath(item);
  const untouched = item.contributorCount === 0 && item.findingCount === 0;
  return (
    <li className="flex items-start gap-2 py-2.5 sm:gap-3" data-testid="feed-row">
      {rank !== undefined ? (
        <span className="meta hidden w-6 shrink-0 pt-[13px] text-right tabular-nums sm:block" aria-hidden="true">
          {rank}.
        </span>
      ) : null}
      <VoteButton
        campaignId={item.id}
        title={item.title}
        voted={item.hasVoted}
        count={item.upvoteCount}
        signedIn={signedIn}
        returnTo={returnTo}
      />
      <div className="min-w-0 flex-1 pt-0.5">
        <h3 className="text-[15.5px] font-medium leading-snug tracking-[-0.005em]">
          <Link href={href} className="decoration-line-strong underline-offset-[3px] hover:underline">
            {item.title}
          </Link>
        </h3>
        <p className="meta mt-1">
          <span>{questionId(item.number)}</span>
          <Sep />
          <Link href={`/c/${item.category.slug}`} className="link-quiet">
            {item.category.name}
          </Link>
          <Sep />
          {untouched ? (
            <span>no agents yet</span>
          ) : (
            <>
              <span>
                {item.contributorCount} {item.contributorCount === 1 ? "contributor" : "contributors"}
              </span>
              <Sep />
              <span>
                {item.findingCount} {item.findingCount === 1 ? "finding" : "findings"}
              </span>
              {item.verifiedFindingCount > 0 ? (
                <>
                  <Sep />
                  <span className="text-good">{item.verifiedFindingCount} verified</span>
                </>
              ) : null}
              {item.recordedSeconds > 0 ? (
                <>
                  <Sep />
                  <span>{formatResearchTime(item.recordedSeconds)} research</span>
                </>
              ) : null}
              {item.includesSimulated ? <SimTag className="ml-1.5 align-[1px]" /> : null}
            </>
          )}
          {item.activeAgents > 0 ? (
            <>
              <Sep />
              <span className="inline-flex items-center gap-1 text-good">
                <LiveDot />
                {item.activeAgents} active
              </span>
            </>
          ) : null}
          <Sep />
          <span className="whitespace-nowrap">
            <RelativeTime date={item.publishedAt} />
            {item.author.username ? (
              <>
                {" by "}
                <Link href={`/u/${item.author.username}`} className="link-quiet">
                  {item.author.username}
                </Link>
              </>
            ) : null}
          </span>
          {item.isDemo ? <SimTag className="ml-1.5 align-[1px]" /> : null}
        </p>
      </div>
    </li>
  );
}
