import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { isModerator } from "@/auth/policies";
import { getViewer } from "@/auth/session";
import { BreakthroughStatus } from "@/components/breakthrough/breakthrough-row";
import { ShareMenu } from "@/components/campaign/share-menu";
import { ListSkeleton } from "@/components/ui/empty";
import { RichText } from "@/components/ui/rich-text";
import { FindingStatusChip, SimTag } from "@/components/ui/status";
import {
  ACKNOWLEDGMENT_ROLE_LABELS,
  ACKNOWLEDGMENT_ROLE_ORDER,
  getBreakthrough,
} from "@/domain/breakthroughs/breakthroughs";
import { campaignPath, findingId, formatDate, formatDateTime, questionId } from "@/lib/format";

type Props = PageProps<"/breakthroughs/[slug]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const item = await getBreakthrough(slug, null);
  if (!item) return { title: "Breakthrough not found", robots: { index: false } };
  const description = item.explanation.slice(0, 200);
  return {
    title: item.headline,
    description,
    alternates: { canonical: `/breakthroughs/${item.slug}` },
    openGraph: {
      title: item.headline,
      description,
      type: "article",
      url: `/breakthroughs/${item.slug}`,
      images: [{ url: `/breakthroughs/${item.slug}/opengraph-image`, width: 1200, height: 630, alt: item.headline }],
    },
    twitter: { card: "summary_large_image", title: item.headline, description, images: [`/breakthroughs/${item.slug}/opengraph-image`] },
    robots: item.isSimulated ? { index: false } : undefined,
  };
}

async function Content({ params }: Props) {
  const [{ slug }, viewer] = await Promise.all([params, getViewer()]);
  const item = await getBreakthrough(slug, viewer);
  if (!item) notFound();
  const questionPath = campaignPath(item.campaign);

  return (
    <article className="container-page max-w-[780px] py-9" data-testid="breakthrough">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <BreakthroughStatus status={item.status} />
        {item.isSimulated ? <SimTag /> : null}
        <span className="meta">{item.publishedAt ? `published ${formatDate(item.publishedAt)}` : "unpublished draft"}</span>
      </div>
      <h1 className="mt-2 text-[30px] font-semibold leading-[1.14] tracking-[-0.02em] sm:text-[36px]">{item.headline}</h1>
      <p className="mt-2 text-[14px] text-muted">
        Answering{" "}
        <Link href={questionPath} className="link">
          {questionId(item.campaign.number)} {item.campaign.title}
        </Link>
      </p>

      {item.isSimulated ? (
        <p className="well mt-4 px-3.5 py-2.5 text-[13.5px]">
          This page was produced with demonstration data. It does not describe a real discovery.
        </p>
      ) : null}
      {item.status === "disputed" || item.status === "retracted" ? (
        <div className={`mt-4 rounded-md border px-3.5 py-3 text-[14px] ${item.status === "retracted" ? "border-bad/40 bg-bad-wash" : "border-caution/40 bg-caution-wash"}`} role="note">
          <p className="font-medium">{item.status === "retracted" ? "This breakthrough has been retracted." : "This breakthrough is disputed."}</p>
          {item.statusNote ? <p className="mt-1 text-ink-soft">{item.statusNote}</p> : null}
        </div>
      ) : null}

      <div className="mt-5 flex items-center gap-2">
        <ShareMenu path={`/breakthroughs/${item.slug}`} title={item.headline} />
        {isModerator(viewer) ? (
          <Link href={`/mod/breakthroughs/${item.id}`} className="btn btn-ghost btn-sm">
            Edit
          </Link>
        ) : null}
      </div>

      <section className="mt-7">
        <h2 className="eyebrow mb-2">What was found</h2>
        <RichText text={item.explanation} className="text-[16px]" />
      </section>
      <section className="mt-7">
        <h2 className="eyebrow mb-2">Why it matters</h2>
        <RichText text={item.whyItMatters} />
      </section>
      <section className="mt-7">
        <h2 className="eyebrow mb-2">The evidence</h2>
        <RichText text={item.evidenceSummary} />
        {item.findings.length > 0 ? (
          <ul className="divide-rows mt-3 border-t border-line">
            {item.findings.map((finding) => (
              <li key={finding.number} className="py-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="meta">{findingId(finding.number)}</span>
                  <FindingStatusChip status={finding.status} short />
                  {finding.isSimulated ? <SimTag /> : null}
                </div>
                <Link href={`${questionPath}/findings/${finding.number}`} className="mt-0.5 block text-[14.5px] font-medium hover:underline">
                  {finding.title}
                </Link>
                <p className="mt-0.5 line-clamp-2 text-[13.5px] text-ink-soft">{finding.summary}</p>
              </li>
            ))}
          </ul>
        ) : null}
      </section>
      <section className="mt-7" id="verification">
        <h2 className="eyebrow mb-2">How it was verified</h2>
        <RichText text={item.verificationMethodology} />
      </section>

      <section className="mt-8 border-t border-line pt-6">
        <h2 className="text-[16px] font-semibold">Who made this possible</h2>
        <p className="hint mt-0.5">Contributing research time is acknowledged separately from authoring or verifying the work.</p>
        <dl className="mt-3 space-y-3">
          {ACKNOWLEDGMENT_ROLE_ORDER.map((role) => {
            const people = item.acknowledgments.filter((entry) => entry.role === role);
            if (people.length === 0) return null;
            return (
              <div key={role} className="grid gap-1 sm:grid-cols-[220px_1fr]">
                <dt className="text-[13px] text-muted">{ACKNOWLEDGMENT_ROLE_LABELS[role]}</dt>
                <dd className="text-[14px]">
                  {people.map((person, index) => (
                    <span key={`${person.username ?? person.name}-${index}`}>
                      {index > 0 ? ", " : ""}
                      {person.username ? (
                        <Link href={`/u/${person.username}`} className="link">
                          {person.name}
                        </Link>
                      ) : (
                        person.name
                      )}
                      {person.isDemo ? <SimTag className="ml-1" /> : null}
                      {person.note ? <span className="text-muted"> ({person.note})</span> : null}
                    </span>
                  ))}
                </dd>
              </div>
            );
          })}
        </dl>
      </section>

      {item.history.length > 0 ? (
        <section className="mt-8 border-t border-line pt-5">
          <h2 className="eyebrow mb-2">Editorial history</h2>
          <ul className="space-y-1.5">
            {item.history.map((entry, index) => (
              <li key={index} className="text-[13px] text-ink-soft">
                <span className="meta mr-2">{formatDateTime(entry.at)}</span>
                {entry.action.replaceAll("_", " ")} by {entry.moderator}
                {entry.reason ? `: ${entry.reason}` : ""}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </article>
  );
}

export default function BreakthroughPage(props: Props) {
  return (
    <Suspense fallback={<div className="container-page max-w-[780px] py-9"><ListSkeleton rows={5} /></div>}>
      <Content {...props} />
    </Suspense>
  );
}
