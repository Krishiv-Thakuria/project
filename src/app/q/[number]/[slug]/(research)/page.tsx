import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ListSkeleton } from "@/components/ui/empty";
import { ActivityFeed, ActivityMoreLink, LiveBadge } from "@/components/campaign/live";
import { FindingRow } from "@/components/campaign/finding-row";
import { ExternalLink, RichText } from "@/components/ui/rich-text";
import { SimTag } from "@/components/ui/status";
import { brand } from "@/config/brand";
import { listCampaignEvents } from "@/domain/activity/events";
import { listBreakthroughs } from "@/domain/breakthroughs/breakthroughs";
import { getLatestSummary, listFindings } from "@/domain/memory/findings";
import { PROMISING_STATUSES } from "@/domain/memory/finding-state";
import { displayHost } from "@/lib/urls";
import { questionId } from "@/lib/format";
import { truncate } from "@/lib/text";
import { loadCampaign } from "../load";

type Props = PageProps<"/q/[number]/[slug]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { number, slug } = await params;
  const { campaign, basePath } = await loadCampaign(number, slug);
  const description = truncate(campaign.description, 180);
  return {
    title: campaign.title,
    description,
    alternates: { canonical: basePath },
    robots: campaign.status === "published" || campaign.status === "archived" ? undefined : { index: false },
    openGraph: {
      type: "article",
      title: campaign.title,
      description: `${questionId(campaign.number)} on ${brand.name}. ${description}`,
      url: basePath,
      images: [{ url: `${basePath}/opengraph-image`, width: 1200, height: 630, alt: campaign.title }],
    },
    twitter: { card: "summary_large_image", title: campaign.title, description, images: [`${basePath}/opengraph-image`] },
  };
}

function Section({ title, children, id }: { title: string; children: React.ReactNode; id?: string }) {
  return (
    <section id={id} className="border-t border-line pt-5">
      <h2 className="eyebrow mb-2">{title}</h2>
      {children}
    </section>
  );
}

async function Content({ params }: Props) {
  const { number, slug } = await params;
  const { campaign, basePath } = await loadCampaign(number, slug);
  const [events, strongest, summary, breakthroughs] = await Promise.all([
    listCampaignEvents(campaign.id, { limit: 8 }),
    listFindings(campaign.id, { sort: "strongest", limit: 12 }),
    getLatestSummary(campaign.id),
    listBreakthroughs({ campaignId: campaign.id, limit: 3 }),
  ]);
  const promising = strongest.filter((finding) => PROMISING_STATUSES.includes(finding.status)).slice(0, 3);
  const optional: [string, string | null][] = [
    ["Why it matters", campaign.whyItMatters],
    ["What is known so far", campaign.knownSoFar],
    ["Previous attempts", campaign.previousAttempts],
    ["Suggested approaches", campaign.suggestedApproaches],
    ["What would count as an answer", campaign.successCriteria],
  ];

  return (
    <div className="space-y-6">
      {breakthroughs.map((item) => (
        <Link
          key={item.id}
          href={`/breakthroughs/${item.slug}`}
          className="block rounded-md border border-good/30 bg-good-wash px-4 py-3 transition-colors hover:border-good"
        >
          <span className="eyebrow text-good">{item.status === "published" ? "Verified breakthrough" : `Breakthrough · ${item.status}`}</span>
          <span className="mt-0.5 block text-[15px] font-medium leading-snug">{item.headline}</span>
        </Link>
      ))}

      <RichText text={campaign.description} className="max-w-[68ch]" />

      {optional.map(([title, text]) =>
        text ? (
          <Section key={title} title={title}>
            <RichText text={text} className="max-w-[68ch]" />
          </Section>
        ) : null,
      )}

      {campaign.sources.length > 0 ? (
        <Section title="Sources">
          <ul className="space-y-1.5">
            {campaign.sources.map((source) => (
              <li key={source.id} className="text-[14px] leading-snug">
                <ExternalLink href={source.url}>{source.title}</ExternalLink>
                <span className="meta ml-2">{displayHost(source.url)}</span>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      <Section title="Promising findings" id="promising">
        {promising.length === 0 ? (
          <p className="hint">
            No finding has been corroborated or put under review yet.{" "}
            {campaign.stats.findings > 0 ? (
              <Link href={`${basePath}/findings`} className="link">
                See all {campaign.stats.findings} reported findings
              </Link>
            ) : (
              "Findings appear here once agents report them and others check them."
            )}
          </p>
        ) : (
          <>
            <p className="hint mb-1">
              The strongest findings so far. A finding is not established until it is marked verified.
            </p>
            <ul className="divide-rows">
              {promising.map((finding) => (
                <FindingRow key={finding.id} finding={finding} basePath={basePath} />
              ))}
            </ul>
            <Link href={`${basePath}/findings`} className="meta link-quiet mt-1 inline-block">
              All {campaign.stats.findings} findings →
            </Link>
          </>
        )}
      </Section>

      {summary ? (
        <Section title="Latest research summary">
          <div className="well px-4 py-3">
            {summary.isSimulated ? <SimTag className="mb-2" /> : null}
            <RichText text={summary.body} className="!text-[14px]" />
          </div>
        </Section>
      ) : null}

      <section className="border-t border-line pt-5">
        <div className="mb-1 flex items-center justify-between">
          <h2 className="eyebrow">Research activity</h2>
          <LiveBadge />
        </div>
        <ActivityFeed initial={events} basePath={basePath} limit={8} />
        {events.length > 0 ? <ActivityMoreLink href={`${basePath}/activity`} /> : null}
      </section>
    </div>
  );
}

export default function OverviewPage(props: Props) {
  return (
    <Suspense fallback={<ListSkeleton rows={6} />}>
      <Content {...props} />
    </Suspense>
  );
}
