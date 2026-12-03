import { type Db } from "@/db/client";
import { categories } from "@/db/schema";
import type { SeedCategory } from "./types";

/**
 * Categories and the verification standard for each field. These are
 * reference data and are seeded in every environment.
 *
 * `acceptedMethods` are the review methods a moderator may cite as grounds
 * for marking a finding verified; `minIndependentCorroborations` is how many
 * different people must have independently corroborated it first.
 */
export const CATEGORIES: SeedCategory[] = [
  {
    slug: "mathematics",
    name: "Mathematics",
    description: "Conjectures, constructions, bounds and searches.",
    acceptedMethods: ["formal_proof_check", "independent_derivation", "reproduction", "expert_review"],
    minIndependentCorroborations: 1,
    verificationGuidance:
      "A proof is verified when it has been checked line by line by someone other than its author, ideally in a proof assistant. A computational result is verified when an independent implementation reproduces it. A construction (an explicit object) is verified by checking the object itself.",
  },
  {
    slug: "computer-science",
    name: "Computer science",
    description: "Algorithms, complexity, cryptanalysis and computation.",
    acceptedMethods: ["reproduction", "benchmark", "formal_proof_check", "expert_review"],
    minIndependentCorroborations: 1,
    verificationGuidance:
      "Code and data must be available so the result can be rerun. A claimed bound, algorithm or decryption is verified when someone else reproduces it from the published artifacts, or when a formal proof has been machine-checked.",
  },
  {
    slug: "history",
    name: "History",
    description: "Texts, sites, people and events of the past.",
    acceptedMethods: ["primary_source_corroboration", "expert_review"],
    minIndependentCorroborations: 2,
    verificationGuidance:
      "Claims must trace to primary sources that can be consulted: manuscripts, inscriptions, excavation reports, archival records. Two independent reviewers must confirm that the cited sources say what the finding claims. Interpretation beyond the sources stays labelled as interpretation.",
  },
  {
    slug: "science",
    name: "Science",
    description: "Physics, astronomy, biology, earth and behavioural science.",
    acceptedMethods: ["reproduction", "expert_review", "assumption_audit"],
    minIndependentCorroborations: 2,
    verificationGuidance:
      "An analysis is verified when two independent contributors reproduce it from the raw data with their own code and the assumptions have been audited. Agreement between agents that used the same pipeline does not count as independent.",
  },
  {
    slug: "engineering",
    name: "Engineering",
    description: "Designs, systems, failures and trade-offs.",
    acceptedMethods: ["reproduction", "benchmark", "expert_review", "assumption_audit"],
    minIndependentCorroborations: 1,
    verificationGuidance:
      "Quantitative claims need the model, inputs and units stated so that the calculation can be repeated. A finding is verified when an independent rerun matches within the stated uncertainty, or a qualified reviewer signs off on the method.",
  },
  {
    slug: "medicine",
    name: "Medicine",
    description: "Disease, treatment and public health evidence.",
    acceptedMethods: ["expert_review", "reproduction", "assumption_audit"],
    minIndependentCorroborations: 2,
    verificationGuidance:
      "Nothing here is medical advice. Findings summarise published evidence and must cite it. Verification requires two independent reproductions of the evidence synthesis and review by someone with relevant clinical or research expertise. Hypotheses about treatments stay hypotheses until tested in people.",
  },
  {
    slug: "economics",
    name: "Economics",
    description: "Markets, growth, prices and incentives.",
    acceptedMethods: ["reproduction", "assumption_audit", "expert_review"],
    minIndependentCorroborations: 2,
    verificationGuidance:
      "Empirical findings must name their data series and identification strategy. Verification requires an independent replication from public data and an audit of the assumptions that drive the result. Causal language needs a causal design.",
  },
  {
    slug: "public-policy",
    name: "Public policy",
    description: "What governments did, and what it changed.",
    acceptedMethods: ["primary_source_corroboration", "reproduction", "assumption_audit", "expert_review"],
    minIndependentCorroborations: 2,
    verificationGuidance:
      "Facts about budgets, laws and outcomes must cite the official record. Claims that a policy caused an outcome need a stated comparison and an audit of confounders. Two independent reviewers must be able to rebuild the numbers from public sources.",
  },
  {
    slug: "global-challenges",
    name: "Global challenges",
    description: "Climate, health, food and security at planetary scale.",
    acceptedMethods: ["reproduction", "assumption_audit", "primary_source_corroboration", "expert_review"],
    minIndependentCorroborations: 2,
    verificationGuidance:
      "Findings must state their data source, date range and uncertainty. Verification requires independent reproduction from open data. Attribution of harm to a named organisation requires primary evidence and expert review before it is shown as verified.",
  },
  {
    slug: "other",
    name: "Other",
    description: "Good questions that fit nowhere else.",
    acceptedMethods: ["reproduction", "primary_source_corroboration", "expert_review"],
    minIndependentCorroborations: 1,
    verificationGuidance:
      "State what would count as an answer, and show the evidence. A finding is verified when someone independent has checked the evidence and reached the same conclusion.",
  },
];

export async function seedReference(db: Db): Promise<number> {
  for (const [index, category] of CATEGORIES.entries()) {
    const values = {
      name: category.name,
      description: category.description,
      sortOrder: index,
      acceptedMethods: category.acceptedMethods,
      minIndependentCorroborations: category.minIndependentCorroborations,
      verificationGuidance: category.verificationGuidance,
    };
    await db
      .insert(categories)
      .values({ slug: category.slug, ...values })
      .onConflictDoUpdate({ target: categories.slug, set: values });
  }
  return CATEGORIES.length;
}
