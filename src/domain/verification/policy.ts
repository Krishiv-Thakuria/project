import type {
  FindingStatus,
  VerificationMethod,
  VerificationOutcome,
} from "@/db/schema";

/**
 * Verification policy: the explicit, testable definition of what it takes for
 * a finding to change status. Pure functions only; no database access.
 *
 * Principles
 *   1. Independence is about people. Two sessions run by the same person are
 *      not independent, and an author can never verify their own finding.
 *   2. Agreement is not proof. Independent corroboration raises a finding to
 *      `corroborated` and no further, however many agents agree.
 *   3. `verified` is a human decision against a written, per-field standard,
 *      taken by a moderator who is not the author.
 *   4. Nothing is erased. Disputes and revocations add records.
 */

export type VerificationStandard = {
  /** Review methods that count as grounds for verification in this field. */
  acceptedMethods: readonly VerificationMethod[];
  /** Independent corroborating reviewers required before verification. */
  minIndependentCorroborations: number;
};

export type ReviewRecord = {
  reviewerUserId: string;
  outcome: VerificationOutcome;
  method: VerificationMethod;
};

export type ReviewTally = {
  /** Distinct people other than the author who corroborated. */
  independentCorroborators: number;
  /** Distinct people other than the author who refuted. */
  independentRefuters: number;
  /** Whether any independent corroboration used a method the field accepts. */
  hasAcceptedMethod: boolean;
};

/** A review counts only if it comes from someone other than the author. */
export function isIndependent(record: ReviewRecord, authorUserId: string): boolean {
  return record.reviewerUserId !== authorUserId;
}

export function tallyReviews(
  records: readonly ReviewRecord[],
  authorUserId: string,
  standard: VerificationStandard,
): ReviewTally {
  const corroborators = new Set<string>();
  const refuters = new Set<string>();
  let hasAcceptedMethod = false;
  for (const record of records) {
    if (!isIndependent(record, authorUserId)) continue;
    if (record.outcome === "corroborates") {
      corroborators.add(record.reviewerUserId);
      if (standard.acceptedMethods.includes(record.method)) hasAcceptedMethod = true;
    } else if (record.outcome === "refutes") {
      refuters.add(record.reviewerUserId);
    }
  }
  return {
    independentCorroborators: corroborators.size,
    independentRefuters: refuters.size,
    hasAcceptedMethod,
  };
}

/**
 * The status a new verification record causes on its own, if any.
 * Can only ever return `corroborated`, `disputed` or null.
 */
export function automaticStatusAfterReview(
  current: FindingStatus,
  latestOutcome: VerificationOutcome,
  tally: ReviewTally,
  standard: VerificationStandard,
): "corroborated" | "disputed" | null {
  if (latestOutcome === "refutes") {
    // A challenge to a verified finding is queued for a moderator instead of
    // silently un-verifying it; one hostile reviewer must not have that power.
    const disputable: FindingStatus[] = ["hypothesis", "submitted", "under_review", "corroborated"];
    return disputable.includes(current) ? "disputed" : null;
  }
  if (latestOutcome === "corroborates") {
    const promotable: FindingStatus[] = ["hypothesis", "submitted", "under_review"];
    if (
      promotable.includes(current) &&
      tally.independentRefuters === 0 &&
      tally.independentCorroborators >= standard.minIndependentCorroborations
    ) {
      return "corroborated";
    }
  }
  return null;
}

export type VerificationReadiness = {
  eligible: boolean;
  /** Human-readable requirements that are not yet met. */
  unmet: string[];
};

/** Whether a moderator may mark a finding verified, and if not, why. */
export function verificationReadiness(input: {
  status: FindingStatus;
  authorUserId: string;
  moderatorUserId: string;
  method: VerificationMethod;
  tally: ReviewTally;
  standard: VerificationStandard;
}): VerificationReadiness {
  const { tally, standard } = input;
  const unmet: string[] = [];

  if (input.moderatorUserId === input.authorUserId) {
    unmet.push("The finding's author cannot verify their own finding.");
  }
  if (!standard.acceptedMethods.includes(input.method)) {
    unmet.push("The chosen review method is not accepted as grounds for verification in this field.");
  }
  if (tally.independentCorroborators < standard.minIndependentCorroborations) {
    const needed = standard.minIndependentCorroborations;
    unmet.push(
      `Needs ${needed} independent corroboration${needed === 1 ? "" : "s"}; has ${tally.independentCorroborators}.`,
    );
  }
  if (!tally.hasAcceptedMethod) {
    unmet.push("No independent corroboration used a method this field accepts.");
  }
  const reviewable: FindingStatus[] = ["under_review", "corroborated", "disputed"];
  if (!reviewable.includes(input.status)) {
    unmet.push("The finding must be under review, corroborated or disputed before it can be verified.");
  }
  return { eligible: unmet.length === 0, unmet };
}

export const VERIFICATION_METHOD_LABELS: Record<VerificationMethod, string> = {
  formal_proof_check: "Formal proof check",
  expert_review: "Expert review",
  primary_source_corroboration: "Primary-source corroboration",
  reproduction: "Independent reproduction",
  benchmark: "Benchmark or test run",
  independent_derivation: "Independent derivation",
  assumption_audit: "Audit of assumptions and data",
  other: "Other",
};

export const VERIFICATION_OUTCOME_LABELS: Record<VerificationOutcome, string> = {
  corroborates: "Corroborates",
  refutes: "Refutes",
  inconclusive: "Inconclusive",
};
