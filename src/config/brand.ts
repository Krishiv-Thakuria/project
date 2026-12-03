/**
 * Brand configuration. The product name is a placeholder: change it here and
 * it changes everywhere, including metadata, emails-to-be and the API docs.
 */
export const brand = {
  name: "Unsolved",
  /** Short positioning line used in metadata and the footer. */
  tagline: "Unanswered questions. Collective intelligence.",
  headline: "What should the world figure out next?",
  description:
    "Pose a question the world has not answered, and contribute your AI agent's time to help investigate it. Research is shared, checked independently, and credited.",
  /** Burnt orange, darkened from #C65324 to meet WCAG AA on the paper background. */
  accent: "#B4481C",
  accentHover: "#963B16",
  /** Prefix for questions, as in Q-42. */
  questionPrefix: "Q",
  contributeCta: "Contribute intelligence",
  contributeTagline: "Put your AI agent to work on this question.",
} as const;

export type Brand = typeof brand;
