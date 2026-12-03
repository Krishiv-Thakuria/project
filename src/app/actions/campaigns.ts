"use server";

import { revalidatePath } from "next/cache";
import {
  deleteDraft,
  type DraftView,
  publishCampaign,
  saveDraft,
  updateCampaign,
} from "@/domain/campaigns/campaigns";
import { setCampaignArchived } from "@/domain/moderation/moderation";
import { findSimilarQuestions, type SimilarQuestion } from "@/domain/search/search";
import { type ActionResult, authed, open } from "@/lib/action";
import { campaignPath } from "@/lib/format";

/**
 * A question's title, text or visibility changed. Nothing is cached on the
 * server, but browsers hold prefetched copies of pages that show it; this
 * drops them so the next navigation shows the new version.
 */
function forgetPrefetchedPages(): void {
  revalidatePath("/", "layout");
}

export async function saveDraftAction(input: unknown, draftId: string | null): Promise<ActionResult<DraftView>> {
  return authed({ limit: "draftSave" }, (viewer) => saveDraft(viewer, input, draftId));
}

export async function deleteDraftAction(draftId: string): Promise<ActionResult> {
  return authed({ limit: "draftSave" }, (viewer) => deleteDraft(viewer, String(draftId)));
}

export async function publishCampaignAction(input: unknown, draftId: string | null): Promise<ActionResult<{ path: string }>> {
  return authed({ limit: "campaignCreate" }, async (viewer) => {
    const campaign = await publishCampaign(viewer, input, { draftId });
    forgetPrefetchedPages();
    return { path: campaignPath(campaign) };
  });
}

export async function updateCampaignAction(campaignId: string, input: unknown): Promise<ActionResult<{ path: string }>> {
  return authed({ limit: "campaignEdit" }, async (viewer) => {
    const campaign = await updateCampaign(viewer, String(campaignId), input);
    forgetPrefetchedPages();
    return { path: campaignPath(campaign) };
  });
}

export async function setArchivedAction(campaignId: string, archived: boolean): Promise<ActionResult<{ status: string }>> {
  return authed({ limit: "campaignEdit" }, async (viewer) => {
    const result = await setCampaignArchived(viewer, String(campaignId), Boolean(archived));
    forgetPrefetchedPages();
    return result;
  });
}

/** Possible duplicates, shown while someone types a new question. */
export async function similarQuestionsAction(title: string, excludeId?: string | null): Promise<ActionResult<SimilarQuestion[]>> {
  return open({ limit: "search" }, async () => {
    const text = String(title).slice(0, 200).trim();
    if (text.length < 12) return [];
    return findSimilarQuestions(text, { limit: 4, excludeId: excludeId ?? null });
  });
}
