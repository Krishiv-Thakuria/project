import { defineConfig, devices } from "@playwright/test";

const PORT = Number(process.env.E2E_PORT ?? 3100);
export const E2E_DATABASE_URL = "postgres://unsolved:unsolved@127.0.0.1:54332/unsolved_e2e";

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
    // The same engine at a phone viewport with touch: layout, navigation and the core journey.
    { name: "mobile", use: { ...devices["Pixel 7"] }, testMatch: /(browse|journey|layout)\.spec\.ts/ },
  ],
  webServer: {
    command: "pnpm exec tsx scripts/e2e-server.ts",
    url: `http://localhost:${PORT}/about`,
    timeout: 420_000,
    reuseExistingServer: !process.env.CI && !!process.env.E2E_REUSE,
    stdout: "pipe",
    stderr: "pipe",
  },
});
