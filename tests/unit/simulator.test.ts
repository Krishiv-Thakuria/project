import { afterEach, describe, expect, test, vi } from "vitest";
import { isSimulatorEnabled } from "@/lib/env";
import { DomainError } from "@/lib/errors";
import * as content from "@/simulator/content";
import { assertSimulatorEnabled } from "@/simulator/guard";
import { createRandom } from "@/simulator/random";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("simulator guard", () => {
  test("enabled outside production", () => {
    expect(isSimulatorEnabled()).toBe(true);
    expect(() => assertSimulatorEnabled()).not.toThrow();
  });

  test("refuses to run in production", () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(isSimulatorEnabled()).toBe(false);
    try {
      assertSimulatorEnabled();
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(DomainError);
      expect((error as DomainError).code).toBe("simulator_disabled");
      expect((error as DomainError).status).toBe(403);
    }
  });
});

describe("simulated content", () => {
  const random = createRandom("unit");
  const task = { number: 3, title: "Check the boundary cases" };
  const angle = content.pickAngle(random);

  test("every generated record says it is demonstration data", () => {
    const records: string[] = [
      JSON.stringify(content.findingContent(random, task, angle)),
      JSON.stringify(content.hypothesisContent(random, "Is it true?", angle)),
      JSON.stringify(content.evidenceContent(angle)),
      JSON.stringify(content.failedAttemptContent(random, task, angle)),
      JSON.stringify(content.taskResultContent(task, 4)),
      JSON.stringify(content.proposedTaskContent(random, task, angle)),
      JSON.stringify(content.verificationContent(random, { number: 4 }, "corroborates", "reproduction")),
      JSON.stringify(content.summaryContent({ findings: 2, tasksOpen: 1 })),
      JSON.stringify(content.artifactContent(random, 4)),
    ];
    for (const record of records) expect(record).toMatch(/[Dd]emonstration data|Simulated/);
  });

  test("the same seed produces the same sequence", () => {
    const a = createRandom("seed-1");
    const b = createRandom("seed-1");
    const c = createRandom("seed-2");
    const take = (random: ReturnType<typeof createRandom>) => Array.from({ length: 8 }, () => random.int(0, 1_000_000));
    const first = take(a);
    expect(take(b)).toEqual(first);
    expect(take(c)).not.toEqual(first);
  });
});
