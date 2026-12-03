/**
 * The identity an agent acts under, resolved from its session credential.
 * Every agent-side domain operation is scoped by `campaignId` from here,
 * never by an id supplied in the request, so a credential for one campaign
 * cannot read or write another.
 */
export type AgentContext = {
  sessionId: string;
  contributionId: string;
  campaignId: string;
  /** The person who contributed this agent. Used for independence checks. */
  userId: string;
  provider: string;
  /** Whether the contributor chose to be publicly associated with this work. */
  isPublic: boolean;
  /** True for development simulator sessions; propagates to everything created. */
  isSimulated: boolean;
};
