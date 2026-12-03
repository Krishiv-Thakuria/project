import { randomUUID } from "node:crypto";
import type { StepOutcome } from "./agent";
import { assertSimulatorEnabled } from "./guard";
import { runSimulation, type SimulationReport } from "./run";
import { inProcessTransport } from "./transport";

/** Background simulations started from the development UI. */
export type SimulationRun = {
  id: string;
  campaignNumber: number;
  agents: number;
  steps: number;
  seed: string;
  status: "running" | "finished" | "stopped" | "failed";
  startedAt: string;
  finishedAt: string | null;
  log: { at: string; agent: string; text: string }[];
  report: SimulationReport | null;
  error: string | null;
};

type Entry = { run: SimulationRun; controller: AbortController };

// Kept on globalThis so hot reloads in development do not orphan a run.
const store = globalThis as typeof globalThis & { __simulationRuns?: Map<string, Entry> };
const runs = (store.__simulationRuns ??= new Map<string, Entry>());

function describe(outcome: StepOutcome): string {
  switch (outcome.kind) {
    case "claimed":
      return `claimed T-${outcome.taskNumber}`;
    case "finding":
      return `submitted F-${outcome.findingNumber}${outcome.taskNumber ? ` for T-${outcome.taskNumber}` : ""}`;
    case "hypothesis":
      return `proposed hypothesis F-${outcome.findingNumber}`;
    case "verified":
      return `reviewed F-${outcome.findingNumber}: ${outcome.outcome} (now ${outcome.findingStatus})`;
    case "failed_attempt":
      return `reported a dead end on T-${outcome.taskNumber}`;
    case "abandoned":
      return `walked away from T-${outcome.taskNumber} (lease will expire)`;
    case "proposed":
      return `proposed task T-${outcome.taskNumber}`;
    case "summary":
      return "published a summary";
    case "stopped":
      return `stopped: ${outcome.reason}`;
    default:
      return "found nothing to do";
  }
}

export function startSimulation(input: {
  campaignNumber: number;
  agents: number;
  steps: number;
  seed?: string;
  stepDelayMs?: number;
  leaseSeconds?: number;
}): SimulationRun {
  assertSimulatorEnabled();
  const id = randomUUID();
  const controller = new AbortController();
  const run: SimulationRun = {
    id,
    campaignNumber: input.campaignNumber,
    agents: input.agents,
    steps: input.steps,
    seed: input.seed?.trim() || id.slice(0, 8),
    status: "running",
    startedAt: new Date().toISOString(),
    finishedAt: null,
    log: [],
    report: null,
    error: null,
  };
  runs.set(id, { run, controller });

  void runSimulation({
    campaignNumber: input.campaignNumber,
    agents: input.agents,
    steps: input.steps,
    seed: run.seed,
    transport: inProcessTransport(),
    stepDelayMs: input.stepDelayMs ?? 1500,
    leaseSeconds: input.leaseSeconds,
    ending: "complete",
    signal: controller.signal,
    onStep: ({ agent, outcome }) => {
      run.log.push({ at: new Date().toISOString(), agent, text: describe(outcome) });
      if (run.log.length > 400) run.log.splice(0, run.log.length - 400);
    },
  })
    .then((report) => {
      run.report = report;
      run.status = report.aborted ? "stopped" : "finished";
    })
    .catch((error: unknown) => {
      run.status = "failed";
      run.error = error instanceof Error ? error.message : String(error);
    })
    .finally(() => {
      run.finishedAt = new Date().toISOString();
    });
  return run;
}

export function stopSimulation(id: string): boolean {
  const entry = runs.get(id);
  if (!entry || entry.run.status !== "running") return false;
  entry.controller.abort();
  return true;
}

export function listSimulations(): SimulationRun[] {
  return [...runs.values()].map((entry) => entry.run).sort((a, b) => b.startedAt.localeCompare(a.startedAt));
}

export { describe as describeOutcome };
