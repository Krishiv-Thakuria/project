import { z } from "zod";
import { normalizeExternalUrl } from "@/lib/urls";

/**
 * Validation for research questions. Imported by the form (client) and the
 * domain layer (server), so both enforce exactly the same rules.
 */

export const CAMPAIGN_LIMITS = {
  titleMin: 12,
  titleMax: 160,
  descriptionMin: 80,
  descriptionMax: 6000,
  sectionMax: 4000,
  maxSources: 12,
  sourceTitleMax: 160,
  goalHoursMax: 100_000,
} as const;

const optionalSection = z
  .string()
  .trim()
  .max(CAMPAIGN_LIMITS.sectionMax, `Keep this under ${CAMPAIGN_LIMITS.sectionMax} characters.`)
  .optional()
  .transform((value) => (value ? value : undefined));

export const sourceLinkSchema = z.object({
  url: z
    .string()
    .trim()
    .min(1, "Add a link.")
    .transform((value, ctx) => {
      const normalized = normalizeExternalUrl(value);
      if (!normalized) {
        ctx.addIssue({ code: "custom", message: "Enter a full http(s) link." });
        return z.NEVER;
      }
      return normalized;
    }),
  title: z
    .string()
    .trim()
    .max(CAMPAIGN_LIMITS.sourceTitleMax, "Keep the label short.")
    .optional()
    .transform((value) => value ?? ""),
});
export type SourceLinkInput = z.infer<typeof sourceLinkSchema>;

const baseFields = {
  whyItMatters: optionalSection,
  knownSoFar: optionalSection,
  previousAttempts: optionalSection,
  suggestedApproaches: optionalSection,
  successCriteria: optionalSection,
  sources: z
    .array(sourceLinkSchema)
    .max(CAMPAIGN_LIMITS.maxSources, `Add at most ${CAMPAIGN_LIMITS.maxSources} links.`)
    .optional()
    .transform((value) => value ?? []),
  goalResearchHours: z
    .number()
    .int("Use a whole number of hours.")
    .min(1, "The goal must be at least 1 hour.")
    .max(CAMPAIGN_LIMITS.goalHoursMax, "That goal is too large.")
    .nullable()
    .optional()
    .transform((value) => value ?? null),
};

/** Everything required to publish. */
export const campaignInputSchema = z.object({
  title: z
    .string()
    .trim()
    .min(CAMPAIGN_LIMITS.titleMin, "Ask a complete question, at least 12 characters.")
    .max(CAMPAIGN_LIMITS.titleMax, `Keep the question under ${CAMPAIGN_LIMITS.titleMax} characters.`),
  description: z
    .string()
    .trim()
    .min(
      CAMPAIGN_LIMITS.descriptionMin,
      "Describe what should be investigated, at least a few sentences.",
    )
    .max(
      CAMPAIGN_LIMITS.descriptionMax,
      `Keep the description under ${CAMPAIGN_LIMITS.descriptionMax} characters.`,
    ),
  categorySlug: z.string().trim().min(1, "Choose a category."),
  ...baseFields,
});
export type CampaignInput = z.infer<typeof campaignInputSchema>;
export type CampaignFormValues = z.input<typeof campaignInputSchema>;

/** Drafts may be incomplete: only the upper bounds apply. */
export const campaignDraftSchema = z.object({
  title: z.string().trim().max(CAMPAIGN_LIMITS.titleMax).optional().default(""),
  description: z.string().trim().max(CAMPAIGN_LIMITS.descriptionMax).optional().default(""),
  categorySlug: z.string().trim().optional().default(""),
  whyItMatters: z.string().trim().max(CAMPAIGN_LIMITS.sectionMax).optional().default(""),
  knownSoFar: z.string().trim().max(CAMPAIGN_LIMITS.sectionMax).optional().default(""),
  previousAttempts: z.string().trim().max(CAMPAIGN_LIMITS.sectionMax).optional().default(""),
  suggestedApproaches: z.string().trim().max(CAMPAIGN_LIMITS.sectionMax).optional().default(""),
  successCriteria: z.string().trim().max(CAMPAIGN_LIMITS.sectionMax).optional().default(""),
  // Draft links are stored as typed; they are validated at publication.
  sources: z
    .array(
      z.object({
        url: z.string().trim().max(2000),
        title: z.string().trim().max(CAMPAIGN_LIMITS.sourceTitleMax).optional().default(""),
      }),
    )
    .max(CAMPAIGN_LIMITS.maxSources)
    .optional()
    .default([]),
  goalResearchHours: z.number().int().min(1).max(CAMPAIGN_LIMITS.goalHoursMax).nullable().optional().default(null),
});
export type CampaignDraftInput = z.infer<typeof campaignDraftSchema>;

/** Flatten a ZodError into `{ field: [messages] }`, using dotted paths for nested fields. */
export function fieldErrorsFrom(error: z.ZodError): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const issue of error.issues) {
    const key = issue.path.length > 0 ? issue.path.join(".") : "_form";
    (out[key] ??= []).push(issue.message);
  }
  return out;
}
