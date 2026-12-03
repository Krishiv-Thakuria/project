import { describe, expect, test } from "vitest";
import { defineProvider, describeProviders, listProviders, resolveLimit, validateAdapter } from "@/integration/providers/registry";
import { CAPABILITY_NAMES } from "@/integration/providers/types";

describe("provider adapters", () => {
  test("Codex and Claude Code are both present, as equals", () => {
    expect(listProviders().map((provider) => provider.key).sort()).toEqual(["claude_code", "codex"]);
  });

  test("every capability defaults to false until a connector proves otherwise", () => {
    for (const provider of listProviders()) {
      for (const name of CAPABILITY_NAMES) expect(provider.capabilities[name], `${provider.key}.${name}`).toBe(false);
    }
  });

  test("percentage limits are unavailable for every shipped provider", () => {
    for (const provider of describeProviders()) {
      const limit = provider.limits.subscription_percent;
      expect(limit.available).toBe(false);
      expect(limit.enforceability).toBe("requested_only");
    }
  });

  test("duration limits are honest about who enforces them", () => {
    for (const provider of listProviders()) {
      const limit = resolveLimit(provider, "duration");
      expect(limit.available).toBe(true);
      expect(limit.enforceability).toBe("platform_enforced");
    }
  });

  test("a capability cannot be declared without the hook that backs it", () => {
    const boastful = defineProvider({
      key: "boastful",
      displayName: "Boastful",
      vendor: "Test",
      description: "Claims metering without implementing it.",
      availability: "not_yet_connectable",
      capabilities: { subscriptionPercentMetering: true },
    });
    const problems = validateAdapter(boastful);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(/subscriptionPercentMetering/);
  });

  test("percentage limits become available only with metering declared and implemented", () => {
    const metered = defineProvider({
      key: "metered",
      displayName: "Metered",
      vendor: "Test",
      description: "Reports subscription usage.",
      availability: "not_yet_connectable",
      capabilities: { subscriptionPercentMetering: true },
      hooks: { readSubscriptionUsage: async () => null } as never,
    });
    const limit = resolveLimit(metered, "subscription_percent");
    expect(limit.available).toBe(true);
    expect(limit.enforceability).toBe("platform_enforced");
  });
});
