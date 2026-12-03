/**
 * Database tooling.
 *
 *   pnpm db:start     Run the embedded development Postgres in the foreground.
 *   pnpm db:migrate   Apply pending migrations.
 *   pnpm db:seed      Seed reference data, launch questions and (dev) demo data.
 *   pnpm db:reset     Drop everything, migrate and seed again. Never in production.
 *
 * Seed flags:  --reference-only   categories and verification standards only
 *              --no-demo          reference data + launch questions, no demo activity
 */
import {
  dropAllObjects,
  loadEnvFiles,
  resolveDatabase,
  runMigrations,
} from "./lib/database";

loadEnvFiles();

const [command = "", ...flags] = process.argv.slice(2);

async function seed(url: string) {
  const { configureDatabase, closeDatabase } = await import("../src/db/client");
  const { runSeed } = await import("../src/db/seed");
  await configureDatabase(url);
  try {
    const summary = await runSeed({
      referenceOnly: flags.includes("--reference-only"),
      demo: !flags.includes("--no-demo") && !flags.includes("--reference-only"),
      log: (message) => console.log(`  ${message}`),
    });
    console.log(`Seed complete: ${summary}`);
  } finally {
    await closeDatabase();
  }
}

async function main() {
  if (command === "start") {
    if (process.env.DATABASE_URL) {
      console.log("DATABASE_URL is set; the embedded database is not needed.");
      return;
    }
    const database = await resolveDatabase({ verbose: flags.includes("--verbose") });
    if (!database.owned) {
      console.log(`Embedded Postgres is already running at ${database.url}`);
      return;
    }
    console.log(`Embedded Postgres ready at ${database.url}\nPress Ctrl+C to stop.`);
    const shutdown = async () => {
      await database.stop();
      process.exit(0);
    };
    process.on("SIGINT", shutdown);
    process.on("SIGTERM", shutdown);
    await new Promise(() => {});
    return;
  }

  const database = await resolveDatabase();
  try {
    switch (command) {
      case "migrate":
        await runMigrations(database.url);
        console.log("Migrations applied.");
        break;
      case "seed":
        await runMigrations(database.url);
        await seed(database.url);
        break;
      case "reset":
        await dropAllObjects(database.url);
        await runMigrations(database.url);
        await seed(database.url);
        break;
      default:
        console.error("Usage: tsx scripts/db.ts <start|migrate|seed|reset> [flags]");
        process.exitCode = 1;
    }
  } finally {
    await database.stop();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
