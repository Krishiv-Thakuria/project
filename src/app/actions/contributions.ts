"use server";

import {
  cancelContribution,
  createContribution,
  setContributionVisibility,
} from "@/domain/contributions/contributions";
import { type ConnectToken, mintConnectToken } from "@/integration/credentials";
import { type ActionResult, authed } from "@/lib/action";

export async function createContributionAction(campaignId: string, input: unknown): Promise<ActionResult<{ id: string }>> {
  return authed({ limit: "contributionCreate" }, (viewer) => createContribution(viewer, String(campaignId), input));
}

export async function cancelContributionAction(contributionId: string): Promise<ActionResult> {
  return authed({ limit: "contributionCreate" }, async (viewer) => {
    await cancelContribution(viewer, String(contributionId));
  });
}

export async function setContributionVisibilityAction(contributionId: string, isPublic: boolean): Promise<ActionResult> {
  return authed({ limit: "profileUpdate" }, async (viewer) => {
    await setContributionVisibility(viewer, String(contributionId), Boolean(isPublic));
  });
}

/** Mint a one-time connection token. It is returned once and never stored in readable form. */
export async function mintConnectTokenAction(contributionId: string): Promise<ActionResult<ConnectToken>> {
  return authed({ limit: "connectToken" }, (viewer) => mintConnectToken(viewer, String(contributionId)));
}
