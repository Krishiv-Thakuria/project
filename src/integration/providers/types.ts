import type { LimitEnforceability, LimitKind } from "@/db/schema";

/**
 * Provider adapter contract.
 *
 * Everything provider-specific lives behind this interface. The platform
 * itself never talks to OpenAI, Anthropic or any other vendor: the real agent
 * connectivity is built separately and plugs in here.
 *
 * Capability flags describe what a provider integration can *prove*, not what
 * it might do in the future. Every flag defaults to `false`, and a flag may
 * only be `true` when the adapter also implements the hook that demonstrates
 * it (see CAPABILITY_HOOKS). `validateAdapter` enforces this at startup, so
 * the platform can never offer a limit it has no way to enforce.
 */
export type ProviderCapabilities = {
  /** Contributors can take part from the browser, with no local install. */
  browserParticipation: boolean;
  /** The platform can start agent runs itself instead of waiting for the user. */
  automaticExecution: boolean;
  /** The integration reports live run state beyond cooperative heartbeats. */
  runtimeMonitoring: boolean;
  /** The platform can stop a running agent from the outside. */
  externalCancellation: boolean;
  /** Token usage is metered by the provider rather than self-reported. */
  tokenMetering: boolean;
  /** Usage can be measured as a share of the contributor's subscription. */
  subscriptionPercentMetering: boolean;
  /** The provider can enforce a hard spending cap on a run. */
  hardSpendingLimits: boolean;
};

export type CapabilityName = keyof ProviderCapabilities;

export const CAPABILITY_NAMES = [
  "browserParticipation",
  "automaticExecution",
  "runtimeMonitoring",
  "externalCancellation",
  "tokenMetering",
  "subscriptionPercentMetering",
  "hardSpendingLimits",
] as const satisfies readonly CapabilityName[];

export const NO_CAPABILITIES: ProviderCapabilities = {
  browserParticipation: false,
  automaticExecution: false,
  runtimeMonitoring: false,
  externalCancellation: false,
  tokenMetering: false,
  subscriptionPercentMetering: false,
  hardSpendingLimits: false,
};

export const CAPABILITY_LABELS: Record<CapabilityName, string> = {
  browserParticipation: "Browser-based participation",
  automaticExecution: "Automatic execution",
  runtimeMonitoring: "Runtime monitoring",
  externalCancellation: "External cancellation",
  tokenMetering: "Token metering",
  subscriptionPercentMetering: "Subscription percentage metering",
  hardSpendingLimits: "Hard spending limits",
};

/** References handed to adapter hooks. Never includes user credentials. */
export type SessionRef = {
  sessionId: string;
  contributionId: string;
  campaignId: string;
};

export type MeteredUsage = {
  quantity: number;
  periodStart: Date;
  periodEnd: Date;
};

/**
 * Hooks an adapter implements to demonstrate a capability. All optional: an
 * adapter with no hooks is valid and simply has no capabilities.
 */
export type ProviderHooks = {
  /** Start a browser-based run. Backs `browserParticipation`. */
  startBrowserSession?: (ref: SessionRef) => Promise<{ launchUrl: string }>;
  /** Start a run without user action. Backs `automaticExecution`. */
  startExecution?: (ref: SessionRef) => Promise<{ externalRunId: string }>;
  /** Report whether a run is really alive. Backs `runtimeMonitoring`. */
  getRuntimeState?: (ref: SessionRef) => Promise<"running" | "idle" | "stopped" | "unknown">;
  /** Stop a run from outside. Backs `externalCancellation`. */
  cancelExecution?: (ref: SessionRef) => Promise<{ stopped: boolean }>;
  /** Provider-side token counts. Backs `tokenMetering`. */
  getTokenUsage?: (ref: SessionRef) => Promise<{ input: MeteredUsage; output: MeteredUsage }>;
  /** Share of subscription allowance consumed. Backs `subscriptionPercentMetering`. */
  getSubscriptionPercentUsed?: (ref: SessionRef) => Promise<MeteredUsage>;
  /** Apply a hard cap to a run. Backs `hardSpendingLimits`. */
  applySpendingLimit?: (
    ref: SessionRef,
    limit: { kind: LimitKind; value: number },
  ) => Promise<{ enforced: boolean }>;
};

/** The hook that must exist for each capability to be declared. */
export const CAPABILITY_HOOKS: Record<CapabilityName, keyof ProviderHooks> = {
  browserParticipation: "startBrowserSession",
  automaticExecution: "startExecution",
  runtimeMonitoring: "getRuntimeState",
  externalCancellation: "cancelExecution",
  tokenMetering: "getTokenUsage",
  subscriptionPercentMetering: "getSubscriptionPercentUsed",
  hardSpendingLimits: "applySpendingLimit",
};

export type ProviderAvailability =
  /** A real connector exists and contributors can use it. */
  | "available"
  /** No connector yet. Contributions can be created but stay pending. */
  | "not_yet_connectable";

export type ProviderAdapter = {
  /** Stable registry key stored on contributions, e.g. `codex`. */
  key: string;
  displayName: string;
  /** Who makes the agent. Shown as plain text, never as an endorsement. */
  vendor: string;
  description: string;
  availability: ProviderAvailability;
  capabilities: ProviderCapabilities;
  hooks: ProviderHooks;
};

export type LimitResolution = {
  kind: LimitKind;
  /** Whether this kind of limit can be selected at all for the provider. */
  available: boolean;
  enforceability: LimitEnforceability;
  /** Plain-language explanation shown to contributors. */
  explanation: string;
};
