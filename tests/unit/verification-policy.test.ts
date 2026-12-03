import { describe, expect, test } from "vitest";
import { automaticStatusAfterReview, tallyReviews, verificationReadiness, type ReviewRecord, type VerificationStandard } from "@/domain/verification/policy";

const standard: VerificationStandard = { acceptedMethods: ["formal_proof_check", "reproduction"], minIndependentCorroborations: 2 };
const review = (reviewerUserId: string, outcome: ReviewRecord["outcome"], method: ReviewRecord["method"] = "reproduction"): ReviewRecord => ({
  reviewerUserId,
  outcome,
  method,
});

describe("tallying reviews", () => {
  test("the author's own reviews never count", () => {
    const tally = tallyReviews([review("author", "corroborates"), review("author", "corroborates")], "author", standard);
    expect(tally).toEqual({ independentCorroborators: 0, independentRefuters: 0, hasAcceptedMethod: false });
  });
  test("one person reviewing many times counts once", () => {
    const tally = tallyReviews([review("a", "corroborates"), review("a", "corroborates"), review("a", "corroborates")], "author", standard);
    expect(tally.independentCorroborators).toBe(1);
  });
  test("accepted methods are tracked separately from agreement", () => {
    const tally = tallyReviews([review("a", "corroborates", "expert_review"), review("b", "corroborates", "expert_review")], "author", standard);
    expect(tally.independentCorroborators).toBe(2);
    expect(tally.hasAcceptedMethod).toBe(false);
  });
});

describe("automatic status changes", () => {
  test("enough independent corroboration yields corroborated, never verified", () => {
    const tally = tallyReviews([review("a", "corroborates"), review("b", "corroborates"), review("c", "corroborates")], "author", standard);
    expect(automaticStatusAfterReview("submitted", "corroborates", tally, standard)).toBe("corroborated");
    expect(automaticStatusAfterReview("corroborated", "corroborates", tally, standard)).toBeNull();
  });
  test("below the threshold nothing changes", () => {
    const tally = tallyReviews([review("a", "corroborates")], "author", standard);
    expect(automaticStatusAfterReview("submitted", "corroborates", tally, standard)).toBeNull();
  });
  test("a refutation disputes an unverified finding", () => {
    const tally = tallyReviews([review("a", "refutes")], "author", standard);
    expect(automaticStatusAfterReview("corroborated", "refutes", tally, standard)).toBe("disputed");
  });
  test("a single refutation cannot silently un-verify a verified finding", () => {
    const tally = tallyReviews([review("a", "refutes")], "author", standard);
    expect(automaticStatusAfterReview("verified", "refutes", tally, standard)).toBeNull();
  });
  test("an outstanding refutation blocks promotion", () => {
    const tally = tallyReviews([review("a", "corroborates"), review("b", "corroborates"), review("c", "refutes")], "author", standard);
    expect(automaticStatusAfterReview("submitted", "corroborates", tally, standard)).toBeNull();
  });
});

describe("moderator verification readiness", () => {
  const ready = tallyReviews([review("a", "corroborates"), review("b", "corroborates")], "author", standard);
  const base = { status: "corroborated" as const, authorUserId: "author", moderatorUserId: "mod", method: "reproduction" as const, tally: ready, standard };

  test("eligible when every requirement is met", () => {
    expect(verificationReadiness(base)).toEqual({ eligible: true, unmet: [] });
  });
  test("a moderator cannot verify their own finding", () => {
    const result = verificationReadiness({ ...base, moderatorUserId: "author" });
    expect(result.eligible).toBe(false);
    expect(result.unmet.join(" ")).toMatch(/own finding/);
  });
  test("the method must be accepted by the field", () => {
    expect(verificationReadiness({ ...base, method: "expert_review" }).eligible).toBe(false);
  });
  test("corroboration threshold is enforced", () => {
    const thin = tallyReviews([review("a", "corroborates")], "author", standard);
    const result = verificationReadiness({ ...base, tally: thin });
    expect(result.eligible).toBe(false);
    expect(result.unmet.join(" ")).toMatch(/Needs 2 independent corroborations; has 1/);
  });
  test("a merely submitted finding cannot be verified", () => {
    expect(verificationReadiness({ ...base, status: "submitted" }).eligible).toBe(false);
  });
});
