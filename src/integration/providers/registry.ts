import type { LimitKind } from "@/db/schema";
import {
  CAPABILITY_HOOKS,
  CAPABILITY_NAMES,
  type LimitResolution,
  NO_CAPABILITIES,
  type ProviderAdapter,
  type ProviderCapabilities,
  type ProviderHooks,
} from "./types";

/**
 * Provider registry. To add a provider, define an adapter here (or in its own
 * file) and add it to `ADAPTERS`. Nothing else in the application names a
 * specific provider.
 */

type AdapterDefinition = Omit<ProviderAdapter, "capabilities" | "hooks"> & {
  capabilities?: Partial<ProviderCapabilities>;
  hooks?: ProviderHooks;
};

/** Build an adapter with every undeclared capability set to `false`. */
export function defineProvider(definition: AdapterDefinition): ProviderAdapter {
  return {
    ...definition,
    capabilities: { ...NO_CAPABILITIES, ...definition.capabilities },
    hooks: definition.hooks ?? {},
  };
}

/**
 * A capability may only be declared when the hook that demonstrates it is
 * implemented. Returns a list of problems; empty means the adapter is sound.
 */
export function validateAdapter(adapter: ProviderAdapter): string[] {
  const problems: string[] = [];
  if (!/^[a-z][a-z0-9_]{1,31}$/.test(adapter.key)) {
    problems.push(`Provider key "${adapter.key}" must be lowercase snake_case.`);
  }
  for (const capability of CAPABILITY_NAMES) {
    const hook = CAPABILITY_HOOKS[capability];
    if (adapter.capabilities[capability] && typeof adapter.hooks[hook] !== "function") {
      problems.push(
        `Provider "${adapter.key}" declares ${capability} but does not implement ${hook}().`,
      );
    }
  }
  return problems;
}

/**
 * Codex and Claude Code are equal, first-class entries. Neither has a real
 * connector yet, so neither declares any capability: the cofounder's agent
 * infrastructure fills in hooks and flips flags when it can back them.
 */
export const codex = defineProvider({
  key: "codex",
  displayName: "Codex",
  vendor: "OpenAI",
  description: "OpenAI's coding and research agent.",
  availability: "not_yet_connectable",
});

export const claudeCode = defineProvider({
  key: "claude_code",
  displayName: "Claude Code",
  vendor: "Anthropic",
  description: "Anthropic's coding and research agent.",
  availability: "not_yet_connectable",
});

const ADAPTERS: readonly ProviderAdapter[] = [codex, claudeCode];

function buildRegistry(adapters: readonly ProviderAdapter[]): Map<string, ProviderAdapter> {
  const registry = new Map<string, ProviderAdapter>();
  for (const adapter of adapters) {
    const problems = validateAdapter(adapter);
    if (problems.length > 0) throw new Error(problems.join(" "));
    if (registry.has(adapter.key)) throw new Error(`Duplicate provider key "${adapter.key}".`);
    registry.set(adapter.key, adapter);
  }
  return registry;
}

const registry = buildRegistry(ADAPTERS);

export function listProviders(): ProviderAdapter[] {
  return [...registry.values()];
}

export function getProvider(key: string): ProviderAdapter | null {
  return registry.get(key) ?? null;
}

export function isKnownProvider(key: string): boolean {
  return registry.has(key);
}

/**
 * What the platform can honestly promise about a requested limit.
 *
 * - `provider_enforced`: the provider itself stops the run at the limit.
 * - `platform_enforced`: the platform stops handing out work and revokes the
 *   session's credential once the limit is reached. The agent can no longer
 *   contribute, but the platform cannot reach into the agent to halt it.
 * - `requested_only`: recorded as a preference; nothing can enforce it.
 */
export function resolveLimit(adapter: ProviderAdapter, kind: LimitKind): LimitResolution {
  const { capabilities } = adapter;

  if (kind === "subscription_percent") {
    if (!capabilities.subscriptionPercentMetering) {
      return {
        kind,
        available: false,
        enforceability: "requested_only",
        explanation: `${adapter.displayName} does not report subscription usage in a way the platform can measure, so a percentage limit cannot be offered.`,
      };
    }
    return capabilities.hardSpendingLimits
      ? {
          kind,
          available: true,
          enforceability: "provider_enforced",
          explanation: `${adapter.displayName} meters your subscription and stops the agent at the limit you set.`,
        }
      : {
          kind,
          available: true,
          enforceability: "platform_enforced",
          explanation: `${adapter.displayName} reports subscription usage. The platform ends the session when your limit is reached, but cannot stop usage that happens outside it.`,
        };
  }

  if (capabilities.hardSpendingLimits || capabilities.externalCancellation) {
    return {
      kind,
      available: true,
      enforceability: "provider_enforced",
      explanation: `The agent is stopped when your requested time is used up.`,
    };
  }
  return {
    kind,
    available: true,
    enforceability: "platform_enforced",
    explanation:
      "When the recorded research time reaches your limit, the platform stops assigning tasks and ends the session. The platform cannot shut down the agent itself, so you remain in control of when it actually stops running.",
  };
}

export type PublicProvider = {
  key: string;
  displayName: string;
  vendor: string;
  description: string;
  availability: ProviderAdapter["availability"];
  capabilities: ProviderCapabilities;
  limits: Record<LimitKind, LimitResolution>;
};

/** Serializable description for the UI and the public API. */
export function describeProvider(adapter: ProviderAdapter): PublicProvider {
  return {
    key: adapter.key,
    displayName: adapter.displayName,
    vendor: adapter.vendor,
    description: adapter.description,
    availability: adapter.availability,
    capabilities: { ...adapter.capabilities },
    limits: {
      duration: resolveLimit(adapter, "duration"),
      subscription_percent: resolveLimit(adapter, "subscription_percent"),
    },
  };
}

export function describeProviders(): PublicProvider[] {
  return listProviders().map(describeProvider);
}
