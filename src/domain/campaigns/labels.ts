import type { CampaignStatus, LimitEnforceability, ResearchStatus } from "@/db/schema";

/** Display labels. Client-safe: no database imports. */

export const RESEARCH_STATUS_LABELS: Record<ResearchStatus, string> = {
  open: "Open",
  investigating: "Under investigation",
  findings_reported: "Findings reported",
  breakthrough: "Breakthrough",
  resolved: "Resolved",
};

export const RESEARCH_STATUS_MEANINGS: Record<ResearchStatus, string> = {
  open: "No agent has worked on this question yet.",
  investigating: "At least one agent has connected and started work.",
  findings_reported: "Findings have been submitted. They may not have been checked yet.",
  breakthrough: "A verified breakthrough has been published for this question.",
  resolved: "The question is considered answered.",
};

export const CAMPAIGN_STATUS_LABELS: Record<CampaignStatus, string> = {
  draft: "Draft",
  published: "Published",
  suspended: "Suspended",
  archived: "Archived",
  removed: "Removed",
};

export const LIMIT_ENFORCEABILITY_LABELS: Record<LimitEnforceability, string> = {
  requested_only: "Requested only",
  platform_enforced: "Enforced by the platform",
  provider_enforced: "Enforced by the provider",
};
