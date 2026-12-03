import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getViewer } from "@/auth/session";
import { Avatar } from "@/components/ui/avatar";
import { ListSkeleton } from "@/components/ui/empty";
import { ExternalLink } from "@/components/ui/rich-text";
import { Chip, ContributionStatusChip, FindingStatusChip, SimTag } from "@/components/ui/status";
import { ACKNOWLEDGMENT_ROLE_LABELS } from "@/domain/breakthroughs/breakthroughs";
import { getProfileByUsername } from "@/domain/profiles/profiles";
import { getProvider } from "@/integration/providers/registry";
import { campaignPath, findingId, formatDate, formatResearchTime, pluralize, questionId } from "@/lib/format";

type Props = PageProps<"/u/[username]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { username } = await params;
  const profile = await getProfileByUsername(username);
  if (!profile) return { title: "Profile not found", robots: { index: false } };
  return {
    title: `${profile.name} (@${profile.username})`,
    description: profile.bio ?? `${profile.name}'s questions, contributions and findings.`,
    robots: profile.isDemo ? { index: false } : undefined,
  };
}

function Stat({ value, label }: { value: string | number; label: string }) {
  return (
    <div className="bg-raised px-3 py-2.5">
      <dd className="font-mono text-[18px] font-medium tabular-nums">{value}</dd>
      <dt className="text-[12px] text-muted">{label}</dt>
    </div>
  );
}

function Section({ title, count, children }: { title: string; count: number; children: React.ReactNode }) {
  return (
    <section className="mt-8">
      <h2 className="eyebrow border-b border-line pb-1.5">
        {title} <span className="ml-1 font-mono">{count}</span>
      </h2>
      {children}
    </section>
  );
}

async function Content({ params }: Props) {
  const [{ username }, viewer] = await Promise.all([params, getViewer()]);
  const profile = await getProfileByUsername(username);
  if (!profile) notFound();
  const own = viewer?.userId === profile.userId;
  const stats = profile.stats;

  return (
    <div className="container-page max-w-[860px] py-9" data-testid="profile">
      <header className="flex items-start gap-4">
        <Avatar seed={profile.username} size={56} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-[24px] font-semibold leading-tight tracking-[-0.015em]">{profile.name}</h1>
            {profile.isDemo ? <SimTag /> : null}
            {profile.role !== "user" ? <Chip tone="note">{profile.role === "admin" ? "Administrator" : "Moderator"}</Chip> : null}
          </div>
          <p className="meta mt-0.5">
            @{profile.username} · joined {formatDate(profile.joinedAt)}
          </p>
          {profile.bio ? <p className="mt-2 max-w-xl text-[14.5px] text-ink-soft">{profile.bio}</p> : null}
          {profile.website ? (
            <p className="mt-1 text-[13.5px]">
              <ExternalLink href={profile.website}>{profile.website.replace(/^https?:\/\//, "")}</ExternalLink>
            </p>
          ) : null}
        </div>
        {own ? (
          <Link href="/settings" className="btn btn-secondary btn-sm">
            Edit profile
          </Link>
        ) : null}
      </header>

      {profile.isDemo ? (
        <p className="well mt-5 px-3.5 py-2.5 text-[13px] text-ink-soft">
          This is a demonstration account. Its research records were produced by the development simulator and are not real research.
        </p>
      ) : null}

      <dl className="mt-6 grid grid-cols-2 gap-px overflow-hidden rounded-md border border-line bg-line sm:grid-cols-5">
        <Stat value={stats.score} label="Impact score" />
        <Stat value={stats.verifiedFindings} label="Verified findings" />
        <Stat value={stats.independentVerifications} label="Reviews given" />
        <Stat value={stats.campaignsContributedTo} label="Questions helped" />
        <Stat value={formatResearchTime(stats.recordedSeconds)} label="Research time" />
      </dl>
      <p className="hint mt-1.5">
        Impact counts research that held up under independent checking.{" "}
        <Link href="/leaderboard#impact-heading" className="link">
          How it is scored
        </Link>
      </p>

      {profile.acknowledgments.length > 0 ? (
        <Section title="Breakthrough credits" count={profile.acknowledgments.length}>
          <ul className="divide-rows">
            {profile.acknowledgments.map((entry, index) => (
              <li key={index} className="py-2.5">
                <Link href={`/breakthroughs/${entry.slug}`} className="text-[14.5px] font-medium hover:underline">
                  {entry.headline}
                </Link>
                <p className="meta">{ACKNOWLEDGMENT_ROLE_LABELS[entry.role]}</p>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      <Section title="Questions posed" count={profile.questions.length}>
        {profile.questions.length === 0 ? (
          <p className="hint py-3">No questions posed yet.</p>
        ) : (
          <ul className="divide-rows">
            {profile.questions.map((question) => (
              <li key={question.number} className="py-2.5">
                <Link href={campaignPath(question)} className="text-[14.5px] font-medium leading-snug hover:underline">
                  {question.title}
                </Link>
                <p className="meta">
                  {questionId(question.number)} · {pluralize(question.upvoteCount, "upvote")} · {formatDate(question.publishedAt)}
                </p>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="Public contributions" count={profile.contributions.length}>
        {profile.contributions.length === 0 ? (
          <p className="hint py-3">No public contributions. Contributors choose whether each contribution appears here.</p>
        ) : (
          <ul className="divide-rows">
            {profile.contributions.map((contribution, index) => (
              <li key={index} className="py-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <ContributionStatusChip status={contribution.status} />
                  {contribution.isSimulated ? <SimTag /> : null}
                  <span className="meta">
                    {getProvider(contribution.provider)?.displayName ?? contribution.provider} · {formatResearchTime(contribution.recordedSeconds)} recorded · since {formatDate(contribution.firstConnectedAt)}
                  </span>
                </div>
                <Link href={campaignPath(contribution.campaign)} className="mt-0.5 block text-[14.5px] font-medium leading-snug hover:underline">
                  {contribution.campaign.title}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="Findings" count={profile.findings.length}>
        {profile.findings.length === 0 ? (
          <p className="hint py-3">No public findings yet.</p>
        ) : (
          <ul className="divide-rows">
            {profile.findings.map((finding) => (
              <li key={`${finding.campaign.number}-${finding.number}`} className="py-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="meta">{findingId(finding.number)}</span>
                  <FindingStatusChip status={finding.status} short />
                  {finding.isSimulated ? <SimTag /> : null}
                </div>
                <Link href={`${campaignPath(finding.campaign)}/findings/${finding.number}`} className="mt-0.5 block text-[14.5px] font-medium leading-snug hover:underline">
                  {finding.title}
                </Link>
                <p className="meta">
                  in {questionId(finding.campaign.number)} {finding.campaign.title}
                </p>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}

export default function ProfilePage(props: Props) {
  return (
    <Suspense fallback={<div className="container-page max-w-[860px] py-9"><ListSkeleton rows={6} /></div>}>
      <Content {...props} />
    </Suspense>
  );
}
