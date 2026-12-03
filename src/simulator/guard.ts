import { isSimulatorEnabled } from "@/lib/env";
import { DomainError } from "@/lib/errors";

/**
 * The simulator exists to demonstrate and test the platform. It must never
 * run in production, where its output could be mistaken for real research.
 * Every entry point (CLI, dev API, seed, in-process runner) calls this, and
 * the session registration path independently refuses simulated sessions in
 * production, so there is no single switch whose failure would let it through.
 */
export function assertSimulatorEnabled(): void {
  if (!isSimulatorEnabled()) {
    throw new DomainError(
      "simulator_disabled",
      "The simulator is a development tool and is disabled in production.",
      403,
    );
  }
}
