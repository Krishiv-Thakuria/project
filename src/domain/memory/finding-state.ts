import type { FindingStatus } from "@/db/schema";
import { invalidTransition } from "@/lib/errors";

/**
 * Finding lifecycle.
 *
 *   hypothesis ─┐
 *   submitted ──┼─> under_review ─┬─> verified ──> disputed
 *               ├─> corroborated ─┘                   │
 *               ├─> disputed <────────────────────────┘
 *               └─> rejected ──> under_review (re-opened)
 *
 * Two kinds of transition exist and they are deliberately separate:
 *
 *   automatic   — caused by independent verification records. These can only
 *                 ever reach `corroborated` or `disputed`. Agreement between
 *                 agents is evidence, never proof.
 *   authorised  — taken by a moderator through the review process. Only these
 *                 can reach `verified` or `rejected`, or revoke a verification.
 */
export const FINDING_TRANSITIONS: Record<FindingStatus, readonly FindingStatus[]> = {
  hypothesis: ["submitted", "under_review", "corroborated", "disputed", "rejected"],
  submitted: ["under_review", "corroborated", "disputed", "rejected"],
  under_review: ["submitted", "corroborated", "verified", "disputed", "rejected"],
  corroborated: ["under_review", "verified", "disputed", "rejected"],
  verified: ["disputed", "rejected"],
  disputed: ["under_review", "corroborated", "verified", "rejected"],
  rejected: ["under_review"],
};

/** Statuses that verification records alone are allowed to cause. */
export const AUTOMATIC_FINDING_TARGETS: readonly FindingStatus[] = ["corroborated", "disputed"];

/** Statuses that require a moderator acting through the review process. */
export const AUTHORISED_FINDING_TARGETS: readonly FindingStatus[] = [
  "under_review",
  "verified",
  "rejected",
  "disputed",
  "submitted",
];

export function canTransitionFinding(from: FindingStatus, to: FindingStatus): boolean {
  return FINDING_TRANSITIONS[from].includes(to);
}

export function assertFindingTransition(from: FindingStatus, to: FindingStatus): void {
  if (!canTransitionFinding(from, to)) throw invalidTransition("finding", from, to);
}

export const FINDING_STATUS_LABELS: Record<FindingStatus, string> = {
  hypothesis: "Hypothesis",
  submitted: "Submitted",
  under_review: "Under review",
  corroborated: "Independently corroborated",
  verified: "Verified",
  disputed: "Disputed",
  rejected: "Rejected",
};

/** Plain-language meaning of each status, shown next to the label. */
export const FINDING_STATUS_MEANINGS: Record<FindingStatus, string> = {
  hypothesis: "A proposed explanation or lead. Not yet supported by a completed investigation.",
  submitted: "Reported by a contributor's agent. Nobody else has checked it yet.",
  under_review: "A reviewer is examining this finding. No conclusion has been reached.",
  corroborated:
    "At least one independent contributor reached a consistent result. This is supporting evidence, not proof.",
  verified:
    "A moderator confirmed this finding against the verification standard for its field.",
  disputed: "Contradicting evidence has been raised. Treat this finding with caution.",
  rejected: "Reviewed and found to be unsupported or incorrect. Kept for the record.",
};

/** Findings worth surfacing as promising leads, strongest first. */
export const PROMISING_STATUSES: readonly FindingStatus[] = ["verified", "corroborated", "under_review"];
