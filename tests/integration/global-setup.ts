import { dropAllObjects, runMigrations, startEmbeddedDatabase } from "../../scripts/lib/database";
import { TEST_DATABASE } from "../../vitest.config";

/**
 * Starts a throwaway Postgres (real binaries, separate port and data
 * directory from development), wipes it, applies every migration and seeds
 * the reference data. Honours an external TEST_DATABASE_URL-style override
 * through the suite's DATABASE_URL only when that server is already running.
 */
export default async function setup() {
  const database = await startEmbeddedDatabase({ ...TEST_DATABASE });
  await dropAllObjects(database.url);
  await runMigrations(database.url);

  const { configureDatabase, closeDatabase, getDb } = await import("../../src/db/client");
  const { seedReference } = await import("../../src/db/seed/reference");
  await configureDatabase(database.url);
  await seedReference(getDb());
  await closeDatabase();

  return async () => {
    await database.stop();
  };
}
