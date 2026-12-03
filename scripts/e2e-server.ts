/**
 * Server for the end-to-end suite (started by Playwright's `webServer`):
 *
 *   1. starts a throwaway Postgres on its own port and data directory,
 *   2. wipes it, applies every migration and seeds the launch questions
 *      (no demonstration data),
 *   3. builds the app for production and serves it with `next start`.
 *
 * The journeys therefore run against the same production build that would be
 * deployed, with the simulator disabled.
 */
import { spawn, spawnSync } from "node:child_process";
import { dropAllObjects, projectRoot, runMigrations, startEmbeddedDatabase } from "./lib/database";

const PORT = Number(process.env.E2E_PORT ?? 3100);
const ORIGIN = `http://localhost:${PORT}`;

async function main(): Promise<void> {
  const database = await startEmbeddedDatabase({ port: 54332, database: "unsolved_e2e", dataDir: ".data/e2e-postgres" });
  await dropAllObjects(database.url);
  await runMigrations(database.url);
  const { configureDatabase, closeDatabase } = await import("../src/db/client");
  const { runSeed } = await import("../src/db/seed");
  await configureDatabase(database.url);
  await runSeed({ demo: false });
  await closeDatabase();

  const env: NodeJS.ProcessEnv = {
    ...process.env,
    NODE_ENV: "production",
    DATABASE_URL: database.url,
    BETTER_AUTH_SECRET: "e2e-only-secret-e2e-only-secret-e2e-only",
    NEXT_PUBLIC_APP_URL: ORIGIN,
    AGENT_CONNECT_ENABLED: "true",
    DISABLE_RATE_LIMITS: "true",
    CRON_SECRET: "e2e-cron-secret",
    NEXT_TELEMETRY_DISABLED: "1",
  };

  if (!process.env.E2E_SKIP_BUILD) {
    const build = spawnSync("pnpm", ["exec", "next", "build"], { cwd: projectRoot, env, stdio: "inherit" });
    if (build.status !== 0) {
      await database.stop();
      process.exit(build.status ?? 1);
    }
  }

  const server = spawn("pnpm", ["exec", "next", "start", "-p", String(PORT)], { cwd: projectRoot, env, stdio: "inherit" });
  let stopping = false;
  const shutdown = async (code = 0) => {
    if (stopping) return;
    stopping = true;
    server.kill("SIGTERM");
    await database.stop().catch(() => undefined);
    process.exit(code);
  };
  process.on("SIGINT", () => void shutdown());
  process.on("SIGTERM", () => void shutdown());
  server.on("exit", (code) => void shutdown(code ?? 0));
}

void main();
