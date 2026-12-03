import type { TaskKind, TaskStatus } from "@/db/schema";
import { invalidTransition } from "@/lib/errors";

/**
 * Research task lifecycle.
 *
 *   available ──claim──> claimed ──start──> in_progress
 *       ^                   │                    │
 *       │   release / lease expiry / failed attempt (attempts remain)
 *       └───────────────────┴────────────────────┘
 *                           │                    │
 *                           └──── complete ──────┴──> submitted ──> under_review ──> verified
 *                                                         │               │
 *                                                         └───────────────┴──────> rejected
 *
 *   claimed | in_progress ──(attempts exhausted)──> failed | expired
 *   rejected | failed | expired ──(owner reopens)──> available
 *
 * A task's own `verified` means "a reviewer accepted this work as completing
 * the task". It says nothing about whether any finding is true; findings have
 * their own, stricter verification process.
 */
export const TASK_TRANSITIONS: Record<TaskStatus, readonly TaskStatus[]> = {
  available: ["claimed"],
  claimed: ["in_progress", "available", "submitted", "failed", "expired"],
  in_progress: ["available", "submitted", "failed", "expired"],
  submitted: ["under_review", "verified", "rejected"],
  under_review: ["verified", "rejected"],
  verified: [],
  rejected: ["available"],
  failed: ["available"],
  expired: ["available"],
};

export function canTransitionTask(from: TaskStatus, to: TaskStatus): boolean {
  return TASK_TRANSITIONS[from].includes(to);
}

export function assertTaskTransition(from: TaskStatus, to: TaskStatus): void {
  if (from !== to && !canTransitionTask(from, to)) throw invalidTransition("task", from, to);
}

/** A dependency is satisfied once it has produced a result others can build on. */
export const DEPENDENCY_SATISFIED_STATUSES: readonly TaskStatus[] = [
  "submitted",
  "under_review",
  "verified",
];

/** Statuses in which a task is being worked on right now. */
export const TASK_HELD_STATUSES: readonly TaskStatus[] = ["claimed", "in_progress"];

/** Statuses from which an owner or moderator can reopen a task. */
export const TASK_REOPENABLE_STATUSES: readonly TaskStatus[] = ["rejected", "failed", "expired"];

/** Directions organise the graph; they are never claimed by agents. */
export function isClaimableKind(kind: TaskKind): boolean {
  return kind !== "direction";
}

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  available: "Available",
  claimed: "Claimed",
  in_progress: "In progress",
  submitted: "Submitted",
  under_review: "Under review",
  verified: "Accepted",
  rejected: "Rejected",
  failed: "Failed",
  expired: "Expired",
};

export const TASK_KIND_LABELS: Record<TaskKind, string> = {
  direction: "Direction",
  task: "Task",
  subtask: "Subtask",
  verification: "Verification",
  replication: "Replication",
};
