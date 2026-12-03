import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { isModerator } from "@/auth/policies";
import { ReportButton } from "@/components/campaign/report-dialog";
import { ShareMenu } from "@/components/campaign/share-menu";
import { FindingDecisionForm } from "@/components/mod/finding-decision";
import { ListSkeleton } from "@/components/ui/empty";
import { ExternalLink, RichText } from "@/components/ui/rich-text";
import { Chip, FindingStatusChip, SimTag } from "@/components/ui/status";
import { FINDING_STATUS_LABELS, FINDING_STATUS_MEANINGS } from "@/domain/memory/finding-state";
import { type EvidenceView, getFindingDetail } from "@/domain/memory/findings";
import { VERIFICATION_METHOD_LABELS, VERIFICATION_OUTCOME_LABELS } from "@/domain/verification/policy";
import { getVerificationContext, previewVerification } from "@/domain/verification/verification";
import { getProvider } from "@/integration/providers/registry";
import { findingId, formatDateTime, taskId } from "@/lib/format";
import { positiveInt } from "@/lib/params";
import { truncate } from "@/lib/text";
import { loadCampaign } from "../../../load";

type Props = PageProps<"/q/[number]/[slug]/findings/[finding]">;

async function load(params: Props["params"]) {
  const { number, slug, finding: raw } = await params;
  const findingNumber = positiveInt(raw);
  if (!findingNumber) notFound();
  const context = await loadCampaign(number, slug, `/findings/${findingNumber}`);
  const finding = await getFindingDetail(context.campaign.id, findingNumber);
  if (!finding) notFound();
  return { ...context, finding };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { campaign, finding } = await load(params);
  return {
    title: `${findingId(finding.number)}: ${finding.title}`,
    description: `${FINDING_STATUS_LABELS[finding.status]} finding on "${campaign.title}". ${truncate(finding.summary, 140)}`,
  };
}

const RELATION_LABELS: Record<string, [outgoing: string, incoming: string]> = {
  builds_on: ["Builds on", "Built on by"],
  supports: ["Supports", "Supported by"],
  contradicts: ["Contradicts", "Contradicted by"],
  refines: ["Refines", "Refined by"],
  duplicates: ["Duplicates", "Duplicated by"],
  supersedes: ["Supersedes", "Superseded by"],
};

const STANCE_TONES = { supports: "good", contradicts: "bad", context: "neutral" } as const;

function EvidenceList({ items }: { items: EvidenceView[] }) {
  return (
    <ul className="space-y-2.5">
      {items.map((item) => (
        <li key={item.id} className="text-[13.5px] leading-snug">
          <div className="flex flex-wrap items-center gap-1.5">
            <Chip tone={STANCE_TONES[item.stance]}>{item.stance}</Chip>
            <span className="meta uppercase">{item.kind}</span>
            {item.isSimulated ? <SimTag /> : null}
          </div>
          <p className="mt-1 text-ink-soft">{item.description}</p>
          {item.excerpt ? <blockquote className="mt-1 border-l-2 border-line-strong pl-3 text-ink-soft">{item.excerpt}</blockquote> : null}
          {item.source ? (
            <p className="mt-0.5">
              <ExternalLink href={item.source.url}>{item.source.title}</ExternalLink>
            </p>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="border-t border-line pt-4">
      <h2 className="eyebrow mb-2">{title}</h2>
      {children}
    </section>
  );
}

async function Content({ params }: Props) {
  const { campaign, viewer, basePath, finding } = await load(params);
  const path = `${basePath}/findings/${finding.number}`;
  const moderator = isModerator(viewer);
  const [context, readiness] = await Promise.all([
    getVerificationContext(campaign.id, finding.number),
    moderator && viewer
      ? previewVerification(viewer.userId, finding.id, campaign.category.acceptedMethods[0] ?? "expert_review")
      : null,
  ]);
  const provider = finding.provider ? (getProvider(finding.provider)?.displayName ?? finding.provider) : null;
  const relations = [
    ...finding.relatedTo.map((relation) => ({ ...relation, label: RELATION_LABELS[relation.relation]?.[0] ?? relation.relation })),
    ...finding.relatedFrom.map((relation) => ({ ...relation, label: RELATION_LABELS[relation.relation]?.[1] ?? relation.relation })),
  ];

  return (
    <article className="space-y-5" data-testid="finding-detail">
      <div>
        <Link href={`${basePath}/findings`} className="meta link-quiet">
          ← All findings
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <span className="meta">{findingId(finding.number)}</span>
          <FindingStatusChip status={finding.status} />
          {finding.isSimulated ? <SimTag /> : null}
        </div>
        <h2 className="mt-1.5 text-[21px] font-semibold leading-snug tracking-[-0.01em]">{finding.title}</h2>
        <p className="meta mt-1.5">
          Reported by{" "}
          {finding.author?.username ? (
            <Link href={`/u/${finding.author.username}`} className="link-quiet text-ink-soft">
              {finding.author.username}
            </Link>
          ) : (
            (finding.author?.name ?? "an anonymous contributor")
          )}
          {provider ? ` via ${provider}` : ""} · {formatDateTime(finding.createdAt)}
          {finding.taskNumber ? (
            <>
              {" · from "}
              <Link href={`${basePath}/tasks/${finding.taskNumber}`} className="link-quiet">
                {taskId(finding.taskNumber)}
              </Link>
            </>
          ) : null}
        </p>
        <div className="mt-3 flex items-center gap-2">
          <ShareMenu path={path} title={`${findingId(finding.number)}: ${finding.title}`} />
          <ReportButton subjectType="finding" subjectId={finding.id} signedIn={!!viewer} returnTo={path} />
        </div>
      </div>

      <div className="well px-4 py-3 text-[13px] leading-snug text-ink-soft" data-testid="finding-status-note">
        <span className="font-medium text-ink">{FINDING_STATUS_LABELS[finding.status]}.</span> {FINDING_STATUS_MEANINGS[finding.status]}
        {context ? (
          <span>
            {" "}
            {context.tally.independentCorroborators} independent{" "}
            {context.tally.independentCorroborators === 1 ? "corroboration" : "corroborations"}
            {context.tally.independentRefuters > 0 ? `, ${context.tally.independentRefuters} refuting` : ""}; this field requires{" "}
            {context.standard.minIndependentCorroborations} before a moderator can verify.
          </span>
        ) : null}
        {finding.possibleDuplicateOf ? (
          <span>
            {" "}
            Possibly a duplicate of{" "}
            <Link href={`${basePath}/findings/${finding.possibleDuplicateOf}`} className="link">
              {findingId(finding.possibleDuplicateOf)}
            </Link>
            .
          </span>
        ) : null}
      </div>

      <p className="max-w-[68ch] text-[15.5px] leading-relaxed">{finding.summary}</p>
      {finding.body ? <RichText text={finding.body} className="max-w-[68ch]" /> : null}

      {finding.methodology ? (
        <Block title="Methodology">
          <RichText text={finding.methodology} className="max-w-[68ch] !text-[14px]" />
        </Block>
      ) : null}

      <Block title={`Evidence (${finding.evidence.length})`}>
        {finding.evidence.length === 0 ? <p className="hint">No evidence has been attached.</p> : <EvidenceList items={finding.evidence} />}
      </Block>

      {relations.length > 0 ? (
        <Block title="Related findings">
          <ul className="space-y-1.5 text-[13.5px]">
            {relations.map((relation, index) => (
              <li key={index} className="flex flex-wrap items-baseline gap-x-2">
                <span className="meta w-28 shrink-0">{relation.label}</span>
                <Link href={`${basePath}/findings/${relation.number}`} className="link">
                  {findingId(relation.number)}: {truncate(relation.title, 80)}
                </Link>
                <FindingStatusChip status={relation.status} short />
              </li>
            ))}
          </ul>
        </Block>
      ) : null}

      <Block title={`Independent reviews (${finding.verifications.length})`}>
        {finding.verifications.length === 0 ? (
          <p className="hint">Nobody has reviewed this finding yet. Its author cannot review it.</p>
        ) : (
          <ul className="divide-rows">
            {finding.verifications.map((review) => (
              <li key={review.id} className="py-3 first:pt-0" data-testid="verification-record">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Chip tone={review.outcome === "corroborates" ? "good" : review.outcome === "refutes" ? "bad" : "neutral"}>
                    {VERIFICATION_OUTCOME_LABELS[review.outcome]}
                  </Chip>
                  <span className="meta">
                    {VERIFICATION_METHOD_LABELS[review.method]} · {review.reviewerKind}
                    {review.reviewer ? ` · ${review.reviewer.username ?? review.reviewer.name}` : " · anonymous"} · {formatDateTime(review.createdAt)}
                  </span>
                  {review.isSimulated ? <SimTag /> : null}
                </div>
                <p className="mt-1.5 text-[13.5px] leading-snug text-ink-soft">{review.comments}</p>
                {review.evidence.length > 0 ? (
                  <div className="mt-2 border-l border-line pl-3">
                    <EvidenceList items={review.evidence} />
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </Block>

      {finding.artifacts.length > 0 ? (
        <Block title="Artifacts">
          <ul className="space-y-3">
            {finding.artifacts.map((artifact) => (
              <li key={artifact.id}>
                <p className="text-[13.5px] font-medium">
                  {artifact.title} <span className="meta ml-1 uppercase">{artifact.kind}</span>
                </p>
                {artifact.description ? <p className="text-[13px] text-ink-soft">{artifact.description}</p> : null}
                {artifact.externalUrl ? <ExternalLink href={artifact.externalUrl} /> : null}
                {artifact.contentText ? (
                  <pre className="well mt-1.5 max-h-72 overflow-auto p-3 font-mono text-[12px] leading-relaxed whitespace-pre-wrap">{artifact.contentText}</pre>
                ) : null}
              </li>
            ))}
          </ul>
        </Block>
      ) : null}

      <Block title="Status history">
        <ol className="space-y-2">
          {finding.history.map((entry, index) => (
            <li key={index} className="text-[13px] leading-snug">
              <span className="meta mr-2">{formatDateTime(entry.createdAt)}</span>
              <span className="font-medium">
                {entry.fromStatus ? `${FINDING_STATUS_LABELS[entry.fromStatus]} → ` : ""}
                {FINDING_STATUS_LABELS[entry.toStatus]}
              </span>
              {entry.actorName ? <span className="text-muted"> by {entry.actorName}</span> : null}
              {entry.reason ? <p className="mt-0.5 text-ink-soft">{entry.reason}</p> : null}
            </li>
          ))}
        </ol>
      </Block>

      {moderator ? (
        <FindingDecisionForm
          findingId={finding.id}
          status={finding.status}
          acceptedMethods={campaign.category.acceptedMethods}
          unmet={readiness?.unmet ?? []}
        />
      ) : null}
    </article>
  );
}

export default function FindingPage(props: Props) {
  return (
    <Suspense fallback={<ListSkeleton rows={5} />}>
      <Content {...props} />
    </Suspense>
  );
}
