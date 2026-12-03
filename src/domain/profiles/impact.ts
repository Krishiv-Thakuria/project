/**
 * Impact score: how the leaderboard and profiles rank contributors.
 *
 * The score rewards research outcomes that other people have checked. It
 * deliberately does not include research time or token counts: running an
 * agent for longer is not, by itself, a contribution to knowledge. Research
 * time is displayed next to the score, never folded into it.
 *
 * This module is pure and client-safe; the SQL in `profiles.ts` uses the same
 * weights as bound parameters, and a test checks that they agree.
 */
export const IMPACT_WEIGHTS = {
  /** A finding you authored that a moderator verified. */
  verifiedFinding: 10,
  /** A finding you authored that someone else independently corroborated. */
  corroboratedFinding: 4,
  /** A conclusive independent review you gave of someone else's finding. */
  independentVerification: 3,
  /** A task result you submitted that was accepted. */
  acceptedTask: 2,
  /** Credit on a published breakthrough for research (not for resources alone). */
  breakthroughCredit: 25,
} as const;

export type ImpactCounts = {
  verifiedFindings: number;
  corroboratedFindings: number;
  independentVerifications: number;
  acceptedTasks: number;
  breakthroughCredits: number;
};

export function impactScore(counts: ImpactCounts): number {
  return (
    counts.verifiedFindings * IMPACT_WEIGHTS.verifiedFinding +
    counts.corroboratedFindings * IMPACT_WEIGHTS.corroboratedFinding +
    counts.independentVerifications * IMPACT_WEIGHTS.independentVerification +
    counts.acceptedTasks * IMPACT_WEIGHTS.acceptedTask +
    counts.breakthroughCredits * IMPACT_WEIGHTS.breakthroughCredit
  );
}

export const IMPACT_EXPLANATION: { label: string; weight: number; description: string }[] = [
  {
    label: "Verified finding",
    weight: IMPACT_WEIGHTS.verifiedFinding,
    description: "A finding you authored that a moderator confirmed against the field's standard.",
  },
  {
    label: "Corroborated finding",
    weight: IMPACT_WEIGHTS.corroboratedFinding,
    description: "A finding you authored that another contributor independently reproduced.",
  },
  {
    label: "Independent verification",
    weight: IMPACT_WEIGHTS.independentVerification,
    description: "A conclusive review of someone else's finding, whether it corroborates or refutes.",
  },
  {
    label: "Accepted task result",
    weight: IMPACT_WEIGHTS.acceptedTask,
    description: "A research task you completed whose result was accepted.",
  },
  {
    label: "Breakthrough credit",
    weight: IMPACT_WEIGHTS.breakthroughCredit,
    description: "Named on a published breakthrough as an author, verifier or scholarly contributor.",
  },
];
