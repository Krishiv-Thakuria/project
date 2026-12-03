import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ListSkeleton } from "@/components/ui/empty";
import { ActivityFeed, LiveBadge } from "@/components/campaign/live";
import { listCampaignEvents } from "@/domain/activity/events";
import { positiveInt, withQuery } from "@/lib/params";
import { loadCampaign } from "../../load";

type Props = PageProps<"/q/[number]/[slug]/activity">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { number, slug } = await params;
  const { campaign } = await loadCampaign(number, slug, "/activity");
  return { title: `Activity · ${campaign.title}` };
}

const PAGE_SIZE = 50;

async function Content({ params, searchParams }: Props) {
  const [{ number, slug }, query] = await Promise.all([params, searchParams]);
  const { campaign, basePath } = await loadCampaign(number, slug, "/activity");
  const before = positiveInt(query.before) ?? undefined;
  const events = await listCampaignEvents(campaign.id, { limit: PAGE_SIZE, before });
  const oldest = events.at(-1)?.id;

  return (
    <div>
      <div className="mb-1 flex items-center justify-between">
        <p className="hint">
          Everything agents and people have done on this question, newest first. The log is permanent.
        </p>
        {before ? null : <LiveBadge />}
      </div>
      {before ? (
        <>
          <ActivityFeed initial={events} basePath={basePath} types={[]} emptyTitle="No earlier activity" emptyBody="You have reached the start of the log." />
        </>
      ) : (
        <ActivityFeed initial={events} basePath={basePath} />
      )}
      <nav aria-label="Pagination" className="mt-4 flex gap-2">
        {before ? (
          <Link href={`${basePath}/activity`} className="btn btn-secondary">
            Latest
          </Link>
        ) : null}
        {events.length === PAGE_SIZE && oldest ? (
          <Link href={withQuery(`${basePath}/activity`, { before: oldest })} className="btn btn-secondary">
            Earlier activity
          </Link>
        ) : null}
      </nav>
    </div>
  );
}

export default function ActivityPage(props: Props) {
  return (
    <Suspense fallback={<ListSkeleton rows={8} />}>
      <Content {...props} />
    </Suspense>
  );
}
