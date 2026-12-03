/** Notification preference definitions. Client-safe: no server imports. */

export const PREFERENCE_KEYS = [
  "newFindings",
  "progress",
  "verificationOutcomes",
  "contributionStatus",
  "breakthroughs",
  "campaignUpdates",
] as const;
export type PreferenceKey = (typeof PREFERENCE_KEYS)[number];
export type NotificationPreferenceValues = Record<PreferenceKey, boolean>;

export const DEFAULT_PREFERENCES: NotificationPreferenceValues = {
  newFindings: true,
  progress: true,
  verificationOutcomes: true,
  contributionStatus: true,
  breakthroughs: true,
  campaignUpdates: true,
};

export const PREFERENCE_LABELS: Record<PreferenceKey, { title: string; description: string }> = {
  newFindings: {
    title: "New findings",
    description: "A finding or hypothesis is submitted to a question you follow.",
  },
  progress: {
    title: "Meaningful progress",
    description: "A followed question gains a corroborated lead or reaches its research goal.",
  },
  verificationOutcomes: {
    title: "Verification outcomes",
    description: "A finding you submitted is corroborated, verified, disputed or rejected.",
  },
  contributionStatus: {
    title: "Contribution status",
    description: "One of your contributions starts, pauses, finishes or fails.",
  },
  breakthroughs: {
    title: "Breakthroughs",
    description: "A breakthrough is published on a question you follow or contributed to.",
  },
  campaignUpdates: {
    title: "Your questions",
    description: "Activity and moderation decisions on questions you posed.",
  },
};
