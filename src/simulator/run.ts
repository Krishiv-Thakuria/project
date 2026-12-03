import { eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { campaigns, categories } from "@/db/schema";
import { listProviders } from "@/integration/providers/registry";
import { notFound } from "@/lib/errors";
import { type AgentProfile, SimulatedAgent, type StepOutcome } from "./agent";
import { AgentClient } from "./client";
import { assertSimulatorEnabled } from "./guard";
import { createRandom } from "./random";
import { ensureDemoContributors, prepareSimulatedContribution } from "./setup";
import type { Transport } from "./transport";

export type SimulationOptions = {
  campaignNumber: number;
  /** Number of simulated agents, 1 to 8. */
  agents: number;
  /** Units of work each agent attempts. */
  steps: number;
  /** Any string. The same seed on the same data produces the same run. */
  seed: string;
  transport: Transport;
  /** Milliseconds between steps. Zero runs as fast as possible. */
  stepDelayMs?: number;
  /** Task lease length in seconds. Short leases make expiry visible sooner. */
  leaseSeconds?: number;
  /** How sessions end: all complete, or a mix of completed, cancelled and left open. */
  ending?: "complete" | "mixed" | "leave_open";
  /** Called after every step, e.g. to advance an injected clock. */
  onStep?: (info: { agent: string; outcome: StepOutcome; index: number }) => void | Promise<void>;
  signal?: AbortSignal;
};

export type SimulationReport = {
  campaignNumber: number;
  agents: { label: string; profile: AgentProfile; provider: string; steps: number; stopReason: string | null }[];
  counts: Record<StepOutcome["kind"], number>;
  aborted: boolean;
};

const PROFILES: readonly AgentProfile[] = [
  "researcher",
  "verifier",
  "researcher",
  "unreliable",
  "researcher",
  "verifier",
  "researcher",
  "researcher",
];

const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve) => {
    if (ms <= 0 || signal?.aborted) return resolve();
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener("abort", () => {
      clearTimeout(timer);
      resolve();
    });
  });

/**
 * Run a deterministic multi-agent simulation against one question.
 *
 * Setup uses the same domain functions as the web app (create contribution,
 * mint connect token). From there every action goes through the public agent
 * API via the supplied transport. Everything created is flagged as simulated.
 */
export async function runSimulation(options: SimulationOptions): Promise<SimulationReport> {
  assertSimulatorEnabled();
  const db = getDb();
  const [campaign] = await db
    .select({
      id: campaigns.id,
      title: campaigns.title,
      status: campaigns.status,
      ownerId: campaigns.ownerId,
      acceptedMethods: categories.acceptedMethods,
    })
    .from(campaigns)
    .innerJoin(categories, eq(categories.id, campaigns.categoryId))
    .where(eq(campaigns.number, options.campaignNumber));
  if (!campaign || campaign.status !== "published") throw notFound("Question");

  const random = createRandom(`${options.seed}:${options.campaignNumber}`);
  const agentCount = Math.max(1, Math.min(8, Math.floor(options.agents)));
  const people = (await ensureDemoContributors(db)).filter((person) => person.id !== campaign.ownerId);
  // Rotate the cast by seed so different questions get different contributors.
  const offset = random.int(0, people.length - 1);
  const cast = Array.from({ length: Math.min(agentCount, people.length) }, (_, index) => {
    return people[(offset + index) % people.length]!;
  });
  const providers = listProviders();

  const agents: { agent: SimulatedAgent; provider: string }[] = [];
  for (const [index, person] of cast.entries()) {
    const provider = providers[(index + offset) % providers.length]!;
    const { connectToken } = await prepareSimulatedContribution(
      person,
      campaign.id,
      { provider: provider.key, minutes: random.pick([60, 180, 180, 360]), isPublic: !random.chance(0.12) },
      db,
    );
    const agent = new SimulatedAgent({
      client: new AgentClient(options.transport, `sim:${options.seed}:${options.campaignNumber}:${index}:${random.id()}`),
      random: createRandom(`${options.seed}:${options.campaignNumber}:${index}`),
      label: `${provider.displayName} (simulated)`,
      profile: PROFILES[index % PROFILES.length]!,
      verificationMethods: campaign.acceptedMethods,
      questionTitle: campaign.title,
      leaseSeconds: options.leaseSeconds,
    });
    await agent.connect(connectToken);
    agents.push({ agent, provider: provider.key });
  }

  const counts: SimulationReport["counts"] = {
    stopped: 0,
    claimed: 0,
    finding: 0,
    hypothesis: 0,
    verified: 0,
    failed_attempt: 0,
    abandoned: 0,
    proposed: 0,
    summary: 0,
    idle: 0,
  };
  let index = 0;
  for (let round = 0; round < options.steps && !options.signal?.aborted; round += 1) {
    for (const { agent } of agents) {
      if (options.signal?.aborted) break;
      if (agent.isStopped) continue;
      const outcome = await agent.step();
      counts[outcome.kind] += 1;
      index += 1;
      await options.onStep?.({ agent: agent.label, outcome, index });
      await sleep(options.stepDelayMs ?? 0, options.signal);
    }
    if (agents.every(({ agent }) => agent.isStopped)) break;
  }

  const ending = options.ending ?? "complete";
  for (const [position, { agent }] of agents.entries()) {
    if (agent.isStopped) continue;
    if (ending === "leave_open") continue;
    if (ending === "mixed") {
      if (position % 4 === 3) await agent.finish("cancel");
      else if (position % 4 === 0) continue; // left running: shows as an active agent
      else await agent.finish("complete");
    } else {
      await agent.finish("complete");
    }
  }
  counts.proposed += agents.reduce(
    (total, { agent }) => total + agent.history.filter((entry) => entry.kind === "proposed").length,
    0,
  );

  return {
    campaignNumber: options.campaignNumber,
    agents: agents.map(({ agent, provider }) => ({
      label: agent.label,
      profile: agent.profile,
      provider,
      steps: agent.history.length,
      stopReason: agent.stopReason,
    })),
    counts,
    aborted: options.signal?.aborted ?? false,
  };
}
