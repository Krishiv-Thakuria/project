import path from "node:path";
import { defineConfig } from "vitest/config";

/** Port and database for the throwaway Postgres the integration suite runs on. */
export const TEST_DATABASE = { port: 54331, database: "unsolved_test", dataDir: ".data/test-postgres" } as const;
const TEST_DATABASE_URL = `postgres://unsolved:unsolved@127.0.0.1:${TEST_DATABASE.port}/${TEST_DATABASE.database}`;

export default defineConfig({
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } },
  oxc: { jsx: { runtime: "automatic" } },
  test: {
    environment: "node",
    projects: [
      {
        extends: true,
        test: { name: "unit", include: ["tests/unit/**/*.test.{ts,tsx}"] },
      },
      {
        extends: true,
        test: {
          name: "integration",
          include: ["tests/integration/**/*.test.ts"],
          globalSetup: ["tests/integration/global-setup.ts"],
          setupFiles: ["tests/integration/setup.ts"],
          // One real database shared by every file: run files one at a time.
          fileParallelism: false,
          pool: "forks",
          testTimeout: 30_000,
          hookTimeout: 120_000,
          env: {
            DATABASE_URL: TEST_DATABASE_URL,
            BETTER_AUTH_SECRET: "integration-test-secret-integration-test-secret",
            NEXT_PUBLIC_APP_URL: "http://localhost:3000",
            DISABLE_RATE_LIMITS: "true",
          },
        },
      },
    ],
  },
});
