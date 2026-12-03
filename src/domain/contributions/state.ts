import type { AgentSessionStatus, ContributionStatus } from "@/db/schema";
import { invalidTransition } from "@/lib/errors";

/**
 * Contribution lifecycle.
 *
 *   pending_connection ─┬─> queued ─┬─> active <──> paused
 *                       │           │      │           │
 *                       └───────────┴──────┴───────────┴─> completed | cancelled | failed | expired
 *
 * `active` is only reachable by an agent session registering through the
 * integration API. Nothing in the web UI can set it.
 */
export const CONTRIBUTION_TRANSITIONS: Record<ContributionStatus, readonly ContributionStatus[]> = {
  pending_connection: ["queued", "active", "cancelled", "failed", "expired"],
  queued: ["active", "cancelled", "failed", "expired"],
  active: ["paused", "completed", "cancelled", "failed", "expired"],
  paused: ["active", "completed", "cancelled", "failed", "expired"],
  completed: [],
  cancelled: [],
  failed: [],
  expired: [],
};

export const OPEN_CONTRIBUTION_STATUSES: readonly ContributionStatus[] = [
  "pending_connection",
  "queued",
  "active",
  "paused",
];

/** States in which a new agent session may be connected. */
export const CONNECTABLE_STATUSES: readonly ContributionStatus[] = [
  "pending_connection",
  "queued",
  "paused",
];

export function isTerminalContributionStatus(status: ContributionStatus): boolean {
  return CONTRIBUTION_TRANSITIONS[status].length === 0;
}

export function canTransitionContribution(
  from: ContributionStatus,
  to: ContributionStatus,
): boolean {
  return CONTRIBUTION_TRANSITIONS[from].includes(to);
}

export function assertContributionTransition(
  from: ContributionStatus,
  to: ContributionStatus,
): void {
  if (!canTransitionContribution(from, to)) throw invalidTransition("contribution", from, to);
}

export const CONTRIBUTION_STATUS_LABELS: Record<ContributionStatus, string> = {
  pending_connection: "Pending connection",
  queued: "Queued",
  active: "Active",
  paused: "Paused",
  completed: "Completed",
  cancelled: "Cancelled",
  failed: "Failed",
  expired: "Expired",
};

export const CONTRIBUTION_STATUS_DESCRIPTIONS: Record<ContributionStatus, string> = {
  pending_connection: "Saved. Waiting for an agent to connect; no research has started.",
  queued: "An agent connector has accepted this contribution and will start it soon.",
  active: "An agent is connected and working on research tasks.",
  paused: "No agent is connected right now. It can be resumed or stopped.",
  completed: "The agent finished and the session is closed.",
  cancelled: "Stopped before finishing.",
  failed: "The agent reported that it could not continue.",
  expired: "No agent connected in time, so this contribution lapsed.",
};

/** Agent session lifecycle. Sessions end; they are never reopened. */
export const SESSION_TRANSITIONS: Record<AgentSessionStatus, readonly AgentSessionStatus[]> = {
  active: ["paused", "completed", "cancelled", "failed", "expired"],
  paused: ["active", "completed", "cancelled", "failed", "expired"],
  completed: [],
  cancelled: [],
  failed: [],
  expired: [],
};

export const LIVE_SESSION_STATUSES: readonly AgentSessionStatus[] = ["active", "paused"];

export function assertSessionTransition(from: AgentSessionStatus, to: AgentSessionStatus): void {
  if (!SESSION_TRANSITIONS[from].includes(to)) throw invalidTransition("agent session", from, to);
}
