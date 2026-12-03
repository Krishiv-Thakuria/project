/**
 * `pnpm dev`: start the embedded Postgres (unless DATABASE_URL points
 * elsewhere), apply migrations, then run the Next.js dev server.
 */
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
  loadEnvFiles,
  projectRoot,
  resolveDatabase,
  runMigrations,
} from "./lib/database";

/** Create `.env.local` with a private auth secret on first run. Never overwrites. */
function ensureLocalSecret() {
  const file = path.join(projectRoot, ".env.local");
  const existing = existsSync(file) ? readFileSync(file, "utf8") : "";
  if (/^BETTER_AUTH_SECRET=.+/m.test(existing) || process.env.BETTER_AUTH_SECRET) return;
  const line = `BETTER_AUTH_SECRET=${randomBytes(32).toString("hex")}\n`;
  if (existing) {
    appendFileSync(file, `${existing.endsWith("\n") ? "" : "\n"}${line}`);
  } else {
    writeFileSync(file, `# Local development secrets. Not committed.\n${line}`);
  }
  console.log("Generated a local BETTER_AUTH_SECRET in .env.local");
}

async function main() {
  ensureLocalSecret();
  loadEnvFiles();

  const database = await resolveDatabase();
  console.log(
    database.owned
      ? `Embedded Postgres started at ${database.url}`
      : `Using database at ${database.url.replace(/:[^:@/]+@/, ":***@")}`,
  );
  await runMigrations(database.url);

  const next = spawn("pnpm", ["exec", "next", "dev", ...process.argv.slice(2)], {
    cwd: projectRoot,
    stdio: "inherit",
    env: { ...process.env, DATABASE_URL: database.url },
  });

  let closing = false;
  const shutdown = async (code: number) => {
    if (closing) return;
    closing = true;
    next.kill("SIGTERM");
    await database.stop();
    process.exit(code);
  };
  process.on("SIGINT", () => void shutdown(0));
  process.on("SIGTERM", () => void shutdown(0));
  next.on("exit", (code) => void shutdown(code ?? 0));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
