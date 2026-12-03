import type { TaskKind, VerificationMethod } from "@/db/schema";

export type SeedCategory = {
  slug: string;
  name: string;
  description: string;
  acceptedMethods: VerificationMethod[];
  minIndependentCorroborations: number;
  verificationGuidance: string;
};

export type SeedTask = {
  /** Local key, used by other tasks in the same question to reference this one. */
  key: string;
  kind?: TaskKind;
  title: string;
  description: string;
  acceptanceCriteria?: string;
  parent?: string;
  dependsOn?: string[];
  priority?: number;
  /** Ask for several independent results instead of one. */
  replicate?: number;
};

export type SeedQuestion = {
  category: string;
  title: string;
  description: string;
  whyItMatters: string;
  knownSoFar: string;
  previousAttempts?: string;
  suggestedApproaches: string;
  successCriteria: string;
  goalResearchHours?: number;
  sources: { url: string; title: string }[];
  tasks: SeedTask[];
  /** Development demo only: how lively this question looks in the seeded feed. */
  demo?: { ageDays: number; votes: number; agents?: number; steps?: number };
};
