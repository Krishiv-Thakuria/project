/**
 * Development simulator, command-line edition:
 *
 *   pnpm sim --question 12 [--agents 3] [--steps 10] [--delay 800] [--seed demo]
 *            [--url http://localhost:3000] [--ending complete|mixed|leave_open]
 *
 * Simulated agents talk to a running dev server over HTTP, through the same
 * public agent API (`/api/agent/v1`) that real connectors will use. The only
 * thing done directly against the database is what a person would do in the
 * browser: create a demo contributor's contribution and mint its one-time
 * connect token.
 *
 * Refuses to run when NODE_ENV=production. The server independently refuses
 * simulated sessions in production.
 */
import { closeDatabase } from "../src/db/client";
import { runSimulation } from "../src/simulator/run";
import { describeOutcome } from "../src/simulator/registry";
import { httpTransport } from "../src/simulator/transport";
import { loadEnvFiles, resolveDatabase } from "./lib/database";

function parseArgs(argv: string[]): Record<string, string> {
  const result: Record<string, string> = {};
  for (let index = 0; index < argv.length; index += 1) {
    const item = argv[index]!;
    if (!item.startsWith("--")) continue;
    const [key, inline] = item.slice(2).split("=", 2);
    const next = argv[index + 1];
    if (inline !== undefined) result[key!] = inline;
    else if (next !== undefined && !next.startsWith("--")) {
      result[key!] = next;
      index += 1;
    } else result[key!] = "true";
  }
  return result;
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const question = Number((args.question ?? args.q ?? "").replace(/^q-?/i, ""));
  if (args.help || !Number.isInteger(question) || question <= 0) {
    console.log("Usage: pnpm sim --question <number> [--agents 3] [--steps 10] [--delay 800] [--seed text] [--url http://localhost:3000] [--ending complete|mixed|leave_open]");
    process.exit(args.help ? 0 : 1);
  }
  if (process.env.NODE_ENV === "production") {
    console.error("The simulator is a development tool and does not run in production.");
    process.exit(1);
  }
  loadEnvFiles();
  const database = await resolveDatabase();
  const baseUrl = (args.url ?? process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
  const ending = args.ending === "mixed" || args.ending === "leave_open" ? args.ending : "complete";
  const controller = new AbortController();
  process.once("SIGINT", () => {
    console.log("\nStopping after the current step…");
    controller.abort();
  });

  try {
    const probe = await fetch(`${baseUrl}/api/agent/v1/providers`).catch(() => null);
    if (!probe?.ok) {
      console.error(`No dev server answered at ${baseUrl}. Start it with \`pnpm dev\`, or pass --url.`);
      process.exitCode = 1;
      return;
    }
    console.log(`Simulating on Q-${question} via ${baseUrl}/api/agent/v1 (demonstration data, marked SIM)`);
    const report = await runSimulation({
      campaignNumber: question,
      agents: Number(args.agents ?? 3),
      steps: Number(args.steps ?? 10),
      seed: args.seed ?? `cli-${Date.now().toString(36)}`,
      transport: httpTransport(baseUrl),
      stepDelayMs: Number(args.delay ?? 800),
      leaseSeconds: args.lease ? Number(args.lease) : undefined,
      ending,
      signal: controller.signal,
      onStep: ({ agent, outcome }) => console.log(`  ${agent}: ${describeOutcome(outcome)}`),
    });
    const summary = Object.entries(report.counts)
      .filter(([, count]) => count > 0)
      .map(([kind, count]) => `${kind} ${count}`)
      .join(", ");
    console.log(`${report.aborted ? "Stopped" : "Finished"}. ${summary || "no activity"}`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  } finally {
    await closeDatabase();
    await database.stop();
  }
}

void main();
