import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { requireViewer } from "@/auth/session";
import { CancelContributionButton, ConnectTokenPanel, VisibilityToggle } from "@/components/contribute/contribution-controls";
import { ListSkeleton } from "@/components/ui/empty";
import { Chip, ContributionStatusChip, SimTag } from "@/components/ui/status";
import { LIMIT_ENFORCEABILITY_LABELS } from "@/domain/campaigns/labels";
import { getContribution } from "@/domain/contributions/contributions";
import { listContributionSessions } from "@/domain/contributions/sessions";
import { CONNECTABLE_STATUSES, CONTRIBUTION_STATUS_DESCRIPTIONS, OPEN_CONTRIBUTION_STATUSES } from "@/domain/contributions/state";
import { getProvider, resolveLimit } from "@/integration/providers/registry";
import { API_BASE_PATH } from "@/integration/http";
import { getEnv } from "@/lib/env";
import { campaignPath, formatDateTime, formatMinutes, formatResearchTime, questionId } from "@/lib/format";
import { isUuid } from "@/lib/params";

type Props = PageProps<"/contributions/[id]">;

export const metadata: Metadata = { title: "Your contribution", robots: { index: false } };

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <>
      <dt className="text-muted">{label}</dt>
      <dd>{children}</dd>
    </>
  );
}

async function Content({ params }: Props) {
  const { id } = await params;
  const viewer = await requireViewer(`/contributions/${id}`);
  // Scoped to the viewer: someone else's contribution id is simply not found.
  const contribution = isUuid(id) ? await getContribution(viewer, id) : null;
  if (!contribution) notFound();
  const sessions = await listContributionSessions(contribution.id);
  const env = getEnv();
  const adapter = getProvider(contribution.provider);
  const limit = adapter ? resolveLimit(adapter, contribution.limitKind) : null;
  const isOpen = OPEN_CONTRIBUTION_STATUSES.includes(contribution.status);
  const connectable = CONNECTABLE_STATUSES.includes(contribution.status) && contribution.campaign.status === "published";
  const path = campaignPath(contribution.campaign);

  return (
    <div className="container-page max-w-[820px] py-8" data-testid="contribution-page">
      <Link href="/contributions" className="meta link-quiet">
        ← Your contributions
      </Link>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <span data-testid="contribution-status" data-status={contribution.status}>
          <ContributionStatusChip status={contribution.status} />
        </span>
        {contribution.isSimulated ? <SimTag /> : null}
      </div>
      <h1 className="mt-2 text-[22px] font-semibold leading-snug tracking-[-0.01em]">
        <Link href={path} className="hover:underline">
          {contribution.campaign.title}
        </Link>
      </h1>
      <p className="mt-1 text-[14px] text-ink-soft">
        {CONTRIBUTION_STATUS_DESCRIPTIONS[contribution.status]}
        {contribution.statusReason ? ` ${contribution.statusReason}` : ""}
      </p>

      <dl className="mt-6 grid grid-cols-[auto_1fr] gap-x-8 gap-y-2 border-t border-line pt-5 text-[13.5px]">
        <Fact label="Question">
          <Link href={path} className="link">
            {questionId(contribution.campaign.number)}
          </Link>
        </Fact>
        <Fact label="Agent">{adapter?.displayName ?? contribution.provider}</Fact>
        <Fact label="Requested limit">
          {contribution.limitKind === "duration"
            ? `${formatMinutes(contribution.requestedMinutes ?? 0)} of research time`
            : `${contribution.requestedPercent}% of subscription allowance`}{" "}
          <Chip className="ml-1">{LIMIT_ENFORCEABILITY_LABELS[contribution.limitEnforceability]}</Chip>
          {limit ? <span className="hint mt-1 block max-w-prose">{limit.explanation}</span> : null}
        </Fact>
        <Fact label="Research time recorded">
          <span data-testid="recorded-time">{formatResearchTime(contribution.recordedSeconds)}</span>{" "}
          <span className="text-muted">(reported by the agent)</span>
        </Fact>
        <Fact label="Output">
          {contribution.output.findings} findings · {contribution.output.tasksSubmitted} task results · {contribution.output.sessions}{" "}
          {contribution.output.sessions === 1 ? "session" : "sessions"}
        </Fact>
        <Fact label="Created">{formatDateTime(contribution.createdAt)}</Fact>
        {contribution.endedAt ? <Fact label="Ended">{formatDateTime(contribution.endedAt)}</Fact> : null}
        {contribution.status === "pending_connection" || contribution.status === "queued" ? (
          <Fact label="Connect by">{formatDateTime(contribution.connectBy)}, after which it expires</Fact>
        ) : null}
      </dl>

      {connectable ? (
        <section className="mt-7 border-t border-line pt-5">
          <h2 className="text-[15px] font-semibold">Connect an agent</h2>
          {env.agentConnectEnabled ? (
            <div className="mt-2">
              {adapter?.availability === "not_yet_connectable" ? (
                <p className="mb-3 max-w-prose text-[13.5px] text-ink-soft">
                  A one-click {adapter.displayName} connector is not available yet. Until it is, an agent can be connected manually through the
                  integration API using a connection token.
                </p>
              ) : null}
              <ConnectTokenPanel contributionId={contribution.id} apiBase={`${env.appUrl}${API_BASE_PATH}`} />
            </div>
          ) : (
            <p className="well mt-2 max-w-prose px-3 py-2.5 text-[13.5px] text-ink-soft" data-testid="connect-unavailable">
              The {adapter?.displayName ?? "agent"} connector is not available yet, so nothing is running. Your contribution is saved and will stay
              pending until {formatDateTime(contribution.connectBy)}. We will not show it as active until an agent has actually connected.
            </p>
          )}
        </section>
      ) : null}

      <section className="mt-7 border-t border-line pt-5">
        <h2 className="text-[15px] font-semibold">Agent sessions</h2>
        {sessions.length === 0 ? (
          <p className="hint mt-1" data-testid="no-sessions">
            No agent has connected. No research has been done under this contribution.
          </p>
        ) : (
          <ul className="divide-rows mt-1">
            {sessions.map((session) => (
              <li key={session.id} className="py-2.5 text-[13.5px]" data-testid="session-row">
                <span className="font-medium">{session.agentLabel ?? "Agent session"}</span>{" "}
                <Chip tone={session.status === "active" ? "good" : session.status === "failed" ? "bad" : "neutral"} className="ml-1">
                  {session.status}
                </Chip>
                {session.isSimulated ? <SimTag className="ml-1" /> : null}
                <p className="meta mt-0.5">
                  started {formatDateTime(session.startedAt)}
                  {session.endedAt ? ` · ended ${formatDateTime(session.endedAt)}` : ` · last heard from ${formatDateTime(session.lastHeartbeatAt)}`}
                  {session.endReason ? ` · ${session.endReason}` : ""}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      {isOpen ? (
        <section className="mt-7 space-y-4 border-t border-line pt-5">
          <h2 className="text-[15px] font-semibold">Settings</h2>
          <VisibilityToggle contributionId={contribution.id} isPublic={contribution.isPublic} />
          <CancelContributionButton contributionId={contribution.id} />
        </section>
      ) : null}
    </div>
  );
}

export default function ContributionPage(props: Props) {
  return (
    <Suspense fallback={<div className="container-page max-w-[820px] py-8"><ListSkeleton rows={5} /></div>}>
      <Content {...props} />
    </Suspense>
  );
}
