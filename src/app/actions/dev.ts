"use server";

import { z } from "zod";
import { type ActionResult, open } from "@/lib/action";
import { assertSimulatorEnabled } from "@/simulator/guard";
import { listSimulations, type SimulationRun, startSimulation, stopSimulation } from "@/simulator/registry";

// Development-only controls. Each action calls the simulator guard first, so
// in production they fail with `simulator_disabled` no matter how they are
// invoked; the simulator itself and session registration re-check as well.

const startSchema = z.object({
  campaignNumber: z.coerce.number().int().positive(),
  agents: z.coerce.number().int().min(1).max(8),
  steps: z.coerce.number().int().min(1).max(60),
  seed: z.string().trim().max(40).optional(),
  stepDelayMs: z.coerce.number().int().min(0).max(10_000).default(1500),
  leaseSeconds: z.coerce.number().int().min(60).max(3600).optional(),
});

export async function startSimulationAction(input: unknown): Promise<ActionResult<SimulationRun>> {
  return open({}, async () => {
    assertSimulatorEnabled();
    return structuredClone(startSimulation(startSchema.parse(input)));
  });
}

export async function stopSimulationAction(id: string): Promise<ActionResult<boolean>> {
  return open({}, async () => {
    assertSimulatorEnabled();
    return stopSimulation(String(id));
  });
}

export async function listSimulationsAction(): Promise<ActionResult<SimulationRun[]>> {
  return open({}, async () => {
    assertSimulatorEnabled();
    return structuredClone(listSimulations()).map((run) => ({ ...run, log: run.log.slice(-60) }));
  });
}
