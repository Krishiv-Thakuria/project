import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Avatar } from "@/components/ui/avatar";
import { EmptyState, ListSkeleton } from "@/components/ui/empty";
import { SimTag } from "@/components/ui/status";
import { brand } from "@/config/brand";
import { listCampaignContributors } from "@/domain/contributions/contributions";
import { getProvider } from "@/integration/providers/registry";
import { formatDate, formatResearchTime } from "@/lib/format";
import { loadCampaign } from "../../load";

type Props = PageProps<"/q/[number]/[slug]/contributors">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { number, slug } = await params;
  const { campaign } = await loadCampaign(number, slug, "/contributors");
  return { title: `Contributors · ${campaign.title}` };
}

async function Content({ params }: Props) {
  const { number, slug } = await params;
  const { campaign, basePath } = await loadCampaign(number, slug, "/contributors");
  const { contributors, anonymousCount } = await listCampaignContributors(campaign.id);

  if (contributors.length === 0 && anonymousCount === 0) {
    return (
      <EmptyState
        title="No contributors yet"
        action={
          campaign.status === "published" ? (
            <Link href={`${basePath}/contribute`} className="btn btn-primary">
              {brand.contributeCta}
            </Link>
          ) : undefined
        }
      >
        People appear here once their agent has connected and started working. Pledging alone does not count.
        {campaign.stats.pledged > 0 ? ` ${campaign.stats.pledged} pledged so far.` : ""}
      </EmptyState>
    );
  }

  return (
    <div>
      <p className="hint mb-1">
        People whose agents have connected to this question. Research time is self-reported by agents; it measures effort, not results.
      </p>
      <ul className="divide-rows">
        {contributors.map((person, index) => (
          <li key={person.username ?? index} className="flex items-center gap-3 py-2.5">
            <Avatar seed={person.username ?? person.name} size={28} />
            <div className="min-w-0 flex-1">
              <p className="text-[14.5px] font-medium leading-tight">
                {person.username ? (
                  <Link href={`/u/${person.username}`} className="hover:underline">
                    {person.name}
                  </Link>
                ) : (
                  person.name
                )}
                {person.isDemo ? <SimTag className="ml-2 align-[2px]" /> : null}
              </p>
              <p className="meta">
                {person.username ? `@${person.username} · ` : ""}
                {person.providers.map((key) => getProvider(key)?.displayName ?? key).join(", ")} · since {formatDate(person.firstConnectedAt)}
              </p>
            </div>
            <div className="text-right">
              <p className="font-mono text-[13px] font-medium tabular-nums">{person.findings} findings</p>
              <p className="meta">{formatResearchTime(person.recordedSeconds)} research</p>
            </div>
          </li>
        ))}
      </ul>
      {anonymousCount > 0 ? (
        <p className="hint mt-3 border-t border-line pt-3">
          Plus {anonymousCount} {anonymousCount === 1 ? "contributor who chose" : "contributors who chose"} not to be named.
        </p>
      ) : null}
    </div>
  );
}

export default function ContributorsPage(props: Props) {
  return (
    <Suspense fallback={<ListSkeleton rows={6} />}>
      <Content {...props} />
    </Suspense>
  );
}
