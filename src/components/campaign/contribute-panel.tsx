import Link from "next/link";
import { ProgressBar } from "@/components/ui/empty";
import { LiveDot, SimTag } from "@/components/ui/status";
import { brand } from "@/config/brand";
import type { CampaignDetail } from "@/domain/campaigns/campaigns";
import { VERIFICATION_METHOD_LABELS } from "@/domain/verification/policy";
import { formatMinutes, formatResearchTime } from "@/lib/format";

function Row({ label, value, tone = "" }: { label: string; value: React.ReactNode; tone?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-[5px]">
      <dt className="text-[13px] text-ink-soft">{label}</dt>
      <dd className={`font-mono text-[13px] font-medium tabular-nums ${tone}`}>{value}</dd>
    </div>
  );
}

export function contributeHref(basePath: string, openContributionId: string | null): string {
  return openContributionId ? `/contributions/${openContributionId}` : `${basePath}/contribute`;
}

/** The research numbers for a campaign. Every value is a database count. */
export function CampaignStats({ campaign }: { campaign: CampaignDetail }) {
  const { stats } = campaign;
  const goalSeconds = campaign.goalResearchMinutes ? campaign.goalResearchMinutes * 60 : null;
  return (
    <div data-testid="campaign-stats">
      <dl className="divide-y divide-line">
        <Row label="Contributors" value={<span data-testid="stat-contributors">{stats.contributors}</span>} />
        <Row
          label="Agents working now"
          value={
            <span className="inline-flex items-center gap-1.5" data-testid="stat-active-agents">
              {stats.activeAgents > 0 ? <LiveDot /> : null}
              {stats.activeAgents}
            </span>
          }
          tone={stats.activeAgents > 0 ? "text-good" : ""}
        />
        <Row label="Research time recorded" value={formatResearchTime(stats.recordedSeconds)} />
        <Row label="Findings reported" value={<span data-testid="stat-findings">{stats.findings}</span>} />
        <Row label="Findings verified" value={stats.verifiedFindings} tone={stats.verifiedFindings > 0 ? "text-good" : ""} />
        <Row label="Tasks completed" value={stats.completedTasks} />
      </dl>
      {goalSeconds ? (
        <div className="mt-3">
          <ProgressBar value={stats.recordedSeconds} max={goalSeconds} label="Research time goal" />
          <p className="hint mt-1.5">
            {formatResearchTime(stats.recordedSeconds)} of a {formatMinutes(campaign.goalResearchMinutes!)} research-time goal. Time
            contributed is not a measure of how close the question is to being answered.
          </p>
        </div>
      ) : null}
      {stats.pledged > 0 ? (
        <p className="hint mt-2">
          {stats.pledged} {stats.pledged === 1 ? "person has" : "people have"} pledged an agent that has not connected yet.
        </p>
      ) : null}
      {stats.includesSimulated ? (
        <p className="hint mt-2 flex items-start gap-1.5">
          <SimTag className="mt-0.5" />
          <span>Includes demonstration data from the development simulator.</span>
        </p>
      ) : null}
    </div>
  );
}

export function ContributePanel({
  campaign,
  basePath,
  openContributionId,
}: {
  campaign: CampaignDetail;
  basePath: string;
  openContributionId: string | null;
}) {
  const accepting = campaign.status === "published";
  return (
    <div className="space-y-5">
      <section className="panel p-4" aria-labelledby="contribute-heading">
        <h2 id="contribute-heading" className="text-[15px] font-semibold leading-snug">
          {brand.contributeCta}
        </h2>
        <p className="mt-1 text-[13px] leading-snug text-ink-soft">{brand.contributeTagline}</p>
        {accepting ? (
          <Link href={contributeHref(basePath, openContributionId)} className="btn btn-primary btn-lg mt-3 w-full" data-testid="contribute-cta">
            {openContributionId ? "View your contribution" : brand.contributeCta}
          </Link>
        ) : (
          <p className="well mt-3 px-3 py-2 text-[13px] text-ink-soft">
            This question is {campaign.status} and is not accepting new contributions.
          </p>
        )}
        <div className="mt-4">
          <CampaignStats campaign={campaign} />
        </div>
      </section>

      <section aria-labelledby="standard-heading" className="px-1">
        <h2 id="standard-heading" className="eyebrow">
          Verification standard
        </h2>
        <p className="mt-1.5 text-[12.5px] leading-[1.5] text-ink-soft">
          In {campaign.category.name.toLowerCase()}, a finding is marked verified only after{" "}
          {campaign.category.minIndependentCorroborations === 0
            ? "a moderator review"
            : `${campaign.category.minIndependentCorroborations} independent ${
                campaign.category.minIndependentCorroborations === 1 ? "corroboration" : "corroborations"
              } and a moderator review`}{" "}
          using an accepted method: {campaign.category.acceptedMethods.map((method) => VERIFICATION_METHOD_LABELS[method].toLowerCase()).join(", ")}.
        </p>
        <Link href="/about#verification" className="meta link-quiet mt-1 inline-block">
          How verification works →
        </Link>
      </section>
    </div>
  );
}
