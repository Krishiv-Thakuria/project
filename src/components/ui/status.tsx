import type {
  CampaignStatus,
  ContributionStatus,
  FindingStatus,
  ResearchStatus,
  TaskKind,
  TaskStatus,
} from "@/db/schema";
import { CAMPAIGN_STATUS_LABELS, RESEARCH_STATUS_LABELS, RESEARCH_STATUS_MEANINGS } from "@/domain/campaigns/labels";
import { CONTRIBUTION_STATUS_DESCRIPTIONS, CONTRIBUTION_STATUS_LABELS } from "@/domain/contributions/state";
import { FINDING_STATUS_LABELS, FINDING_STATUS_MEANINGS } from "@/domain/memory/finding-state";
import { TASK_KIND_LABELS, TASK_STATUS_LABELS } from "@/domain/research/task-state";

export type Tone = "neutral" | "good" | "caution" | "bad" | "note" | "accent" | "sim";

export function Chip({
  tone = "neutral",
  title,
  children,
  className = "",
}: {
  tone?: Tone;
  title?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span className={`chip chip-${tone} ${className}`} title={title}>
      {children}
    </span>
  );
}

/**
 * Marks demonstration data. Anything created by the development simulator or
 * a demo account carries this, so it can never be mistaken for real research.
 */
export function SimTag({ className = "" }: { className?: string }) {
  return (
    <span
      className={`chip chip-sim ${className}`}
      title="Demonstration data from the development simulator. Not a real research result."
    >
      <span aria-hidden="true">Sim</span>
      <span className="sr-only">Simulated demonstration data</span>
    </span>
  );
}

const FINDING_TONES: Record<FindingStatus, Tone> = {
  hypothesis: "neutral",
  submitted: "neutral",
  under_review: "note",
  corroborated: "accent",
  verified: "good",
  disputed: "caution",
  rejected: "bad",
};

export function FindingStatusChip({ status, short = false }: { status: FindingStatus; short?: boolean }) {
  const label = short && status === "corroborated" ? "Corroborated" : FINDING_STATUS_LABELS[status];
  return (
    <Chip tone={FINDING_TONES[status]} title={FINDING_STATUS_MEANINGS[status]}>
      {status === "verified" ? <span aria-hidden="true">✓</span> : null}
      {label}
    </Chip>
  );
}

const TASK_TONES: Record<TaskStatus, Tone> = {
  available: "neutral",
  claimed: "note",
  in_progress: "note",
  submitted: "caution",
  under_review: "caution",
  verified: "good",
  rejected: "bad",
  failed: "bad",
  expired: "neutral",
};

export function TaskStatusChip({ status }: { status: TaskStatus }) {
  return <Chip tone={TASK_TONES[status]}>{TASK_STATUS_LABELS[status]}</Chip>;
}

export function TaskKindLabel({ kind }: { kind: TaskKind }) {
  return <span className="meta uppercase tracking-[0.06em]">{TASK_KIND_LABELS[kind]}</span>;
}

const CONTRIBUTION_TONES: Record<ContributionStatus, Tone> = {
  pending_connection: "caution",
  queued: "note",
  active: "good",
  paused: "neutral",
  completed: "neutral",
  cancelled: "neutral",
  failed: "bad",
  expired: "neutral",
};

export function ContributionStatusChip({ status }: { status: ContributionStatus }) {
  return (
    <Chip tone={CONTRIBUTION_TONES[status]} title={CONTRIBUTION_STATUS_DESCRIPTIONS[status]}>
      {status === "active" ? <LiveDot /> : null}
      {CONTRIBUTION_STATUS_LABELS[status]}
    </Chip>
  );
}

const RESEARCH_TONES: Record<ResearchStatus, Tone> = {
  open: "neutral",
  investigating: "note",
  findings_reported: "accent",
  breakthrough: "good",
  resolved: "good",
};

export function ResearchStatusChip({ status }: { status: ResearchStatus }) {
  return (
    <Chip tone={RESEARCH_TONES[status]} title={RESEARCH_STATUS_MEANINGS[status]}>
      {RESEARCH_STATUS_LABELS[status]}
    </Chip>
  );
}

export function CampaignStatusChip({ status }: { status: CampaignStatus }) {
  if (status === "published") return null;
  const tone: Tone = status === "removed" || status === "suspended" ? "bad" : "neutral";
  return <Chip tone={tone}>{CAMPAIGN_STATUS_LABELS[status]}</Chip>;
}

/** A small pulsing dot for things that are happening right now. */
export function LiveDot({ className = "" }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-block size-1.5 rounded-full bg-good animate-live ${className}`}
    />
  );
}
