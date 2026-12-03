"use server";

import { type FollowResult, setFollow, setVote, type VoteResult } from "@/domain/campaigns/engagement";
import { createReport } from "@/domain/moderation/moderation";
import { type ActionResult, authed } from "@/lib/action";

export async function voteAction(campaignId: string, voted: boolean): Promise<ActionResult<VoteResult>> {
  return authed({ limit: "vote" }, (viewer) => setVote(viewer, String(campaignId), Boolean(voted)));
}

export async function followAction(campaignId: string, following: boolean): Promise<ActionResult<FollowResult>> {
  return authed({ limit: "follow" }, (viewer) => setFollow(viewer, String(campaignId), Boolean(following)));
}

export async function reportAction(input: {
  subjectType: string;
  subjectId: string;
  reason: string;
  details: string;
}): Promise<ActionResult<{ alreadyReported: boolean }>> {
  return authed({ limit: "report" }, async (viewer) => {
    const result = await createReport(viewer, input);
    return { alreadyReported: result.alreadyReported };
  });
}
