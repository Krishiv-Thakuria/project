"use server";

import { revalidatePath } from "next/cache";
import {
  deleteBreakthroughDraft,
  publishBreakthrough,
  saveBreakthroughDraft,
  setBreakthroughStatus,
  updateBreakthrough,
} from "@/domain/breakthroughs/breakthroughs";
import {
  type CampaignModeration,
  findUserByUsername,
  moderateCampaign,
  resolveReport,
  setFindingRemoved,
  setUserRole,
} from "@/domain/moderation/moderation";
import { decideFinding } from "@/domain/verification/verification";
import type { UserRole } from "@/db/schema";
import { type ActionResult, moderated } from "@/lib/action";
import { notFound } from "@/lib/errors";

export async function decideFindingAction(
  findingId: string,
  input: { decision: string; reason: string; method?: string },
): Promise<ActionResult<{ status: string }>> {
  return moderated(async (viewer) => {
    const result = await decideFinding(viewer, findingId, { ...input, method: input.method || undefined });
    revalidatePath("/mod/findings");
    return result;
  });
}

export async function removeFindingAction(findingId: string, removed: boolean, reason: string): Promise<ActionResult> {
  return moderated(async (viewer) => {
    await setFindingRemoved(viewer, findingId, removed, reason);
  });
}

export async function resolveReportAction(
  reportId: string,
  outcome: "actioned" | "dismissed",
  reason: string,
): Promise<ActionResult> {
  return moderated(async (viewer) => {
    await resolveReport(viewer, reportId, outcome, reason);
  });
}

export async function moderateCampaignAction(
  campaignId: string,
  move: CampaignModeration,
  reason: string,
): Promise<ActionResult<{ status: string }>> {
  return moderated((viewer) => moderateCampaign(viewer, campaignId, move, reason));
}

export async function setRoleAction(username: string, role: UserRole, reason: string): Promise<ActionResult> {
  return moderated(async (viewer) => {
    const target = await findUserByUsername(viewer, username.trim().toLowerCase().replace(/^@/, ""));
    if (!target) throw notFound("User");
    await setUserRole(viewer, target.id, role, reason);
  });
}

export async function saveBreakthroughAction(
  campaignId: string,
  input: unknown,
  breakthroughId?: string,
): Promise<ActionResult<{ id: string; slug: string }>> {
  return moderated((viewer) => saveBreakthroughDraft(viewer, campaignId, input, breakthroughId));
}

export async function updateBreakthroughAction(
  breakthroughId: string,
  input: unknown,
  reason: string,
): Promise<ActionResult<{ slug: string }>> {
  return moderated((viewer) => updateBreakthrough(viewer, breakthroughId, input, reason));
}

export async function publishBreakthroughAction(breakthroughId: string): Promise<ActionResult<{ slug: string }>> {
  return moderated((viewer) => publishBreakthrough(viewer, breakthroughId));
}

export async function setBreakthroughStatusAction(
  breakthroughId: string,
  to: "disputed" | "retracted" | "published",
  reason: string,
): Promise<ActionResult<{ slug: string; status: string }>> {
  return moderated((viewer) => setBreakthroughStatus(viewer, breakthroughId, to, reason));
}

export async function deleteBreakthroughDraftAction(breakthroughId: string): Promise<ActionResult> {
  return moderated(async (viewer) => {
    await deleteBreakthroughDraft(viewer, breakthroughId);
  });
}
