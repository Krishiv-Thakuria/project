"use server";

import {
  createTask,
  decideTaskProposal,
  reopenTask,
  reviewTask,
  type TaskReviewDecision,
  updateTask,
} from "@/domain/research/tasks";
import { type ActionResult, authed } from "@/lib/action";

// Authorization (owner or moderator of the task's question) is enforced in
// the domain layer for every one of these.

export async function createTaskAction(campaignId: string, input: unknown): Promise<ActionResult<{ id: string; number: number }>> {
  return authed({ limit: "taskManage" }, (viewer) => createTask(viewer, String(campaignId), input));
}

export async function updateTaskAction(taskId: string, input: unknown): Promise<ActionResult> {
  return authed({ limit: "taskManage" }, (viewer) => updateTask(viewer, String(taskId), input));
}

export async function decideProposalAction(taskId: string, decision: "approved" | "declined"): Promise<ActionResult> {
  return authed({ limit: "taskManage" }, (viewer) =>
    decideTaskProposal(viewer, String(taskId), decision === "approved" ? "approved" : "declined"),
  );
}

export async function reviewTaskAction(taskId: string, decision: TaskReviewDecision, note: string): Promise<ActionResult> {
  return authed({ limit: "taskManage" }, (viewer) => {
    const safe: TaskReviewDecision = decision === "verified" || decision === "rejected" ? decision : "under_review";
    return reviewTask(viewer, String(taskId), safe, String(note ?? "").trim().slice(0, 2000) || null);
  });
}

export async function reopenTaskAction(taskId: string): Promise<ActionResult> {
  return authed({ limit: "taskManage" }, (viewer) => reopenTask(viewer, String(taskId)));
}
