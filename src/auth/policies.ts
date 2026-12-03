import type { CampaignStatus, UserRole } from "@/db/schema";
import { forbidden, unauthenticated } from "@/lib/errors";

/**
 * Authorization policies. Every domain mutation calls one of these on the
 * server; hiding a control in the UI is never the only protection.
 *
 * "Campaign owner" is a relationship to a campaign, not a global role.
 */

export type Actor = {
  userId: string;
  role: UserRole;
};

export type MaybeActor = Actor | null | undefined;

export function requireActor(actor: MaybeActor): Actor {
  if (!actor) throw unauthenticated();
  return actor;
}

export function isModerator(actor: MaybeActor): boolean {
  return actor?.role === "moderator" || actor?.role === "admin";
}

export function isAdmin(actor: MaybeActor): boolean {
  return actor?.role === "admin";
}

export function requireModerator(actor: MaybeActor): Actor {
  const resolved = requireActor(actor);
  if (!isModerator(resolved)) throw forbidden("Only moderators can do that.");
  return resolved;
}

export function requireAdmin(actor: MaybeActor): Actor {
  const resolved = requireActor(actor);
  if (!isAdmin(resolved)) throw forbidden("Only administrators can do that.");
  return resolved;
}

type CampaignRef = { ownerId: string; status: CampaignStatus };

export function isCampaignOwner(actor: MaybeActor, campaign: { ownerId: string }): boolean {
  return !!actor && actor.userId === campaign.ownerId;
}

/** Published and archived campaigns are public; everything else is restricted. */
export function canViewCampaign(actor: MaybeActor, campaign: CampaignRef): boolean {
  if (campaign.status === "published" || campaign.status === "archived") return true;
  if (campaign.status === "removed") return isModerator(actor);
  return isCampaignOwner(actor, campaign) || isModerator(actor);
}

export function canEditCampaign(actor: MaybeActor, campaign: CampaignRef): boolean {
  if (!actor) return false;
  if (isModerator(actor)) return campaign.status !== "removed";
  if (!isCampaignOwner(actor, campaign)) return false;
  // Owners cannot edit their way around a moderation decision.
  return campaign.status === "draft" || campaign.status === "published";
}

/** Owners and moderators organise the research task graph. */
export function canManageTasks(actor: MaybeActor, campaign: CampaignRef): boolean {
  if (!actor) return false;
  if (isModerator(actor)) return campaign.status !== "removed";
  return isCampaignOwner(actor, campaign) && campaign.status === "published";
}

/** Campaigns accept new research only while published. */
export function acceptsResearch(campaign: { status: CampaignStatus }): boolean {
  return campaign.status === "published";
}

export function assert(allowed: boolean, message?: string): void {
  if (!allowed) throw forbidden(message);
}
