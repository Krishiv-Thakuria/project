import { execFileSync } from "node:child_process";
import path from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { expect, type APIRequestContext, type Locator, type Page } from "@playwright/test";
import { E2E_DATABASE_URL } from "../../playwright.config";

export const API = "/api/agent/v1";
export const PASSWORD = "correct-horse-battery";

let counter = 0;
export function uniqueTag(): string {
  counter += 1;
  return `${Date.now().toString(36)}${counter}${Math.random().toString(36).slice(2, 6)}`;
}

export type Account = { name: string; username: string; email: string };

export function newAccount(prefix = "e2e"): Account {
  const tag = uniqueTag();
  const username = `${prefix}_${tag}`.slice(0, 24).toLowerCase();
  return { name: `Person ${tag.slice(-4)}`, username, email: `${username}@example.test` };
}

export async function signUp(page: Page, account: Account = newAccount(), next = "/"): Promise<Account> {
  await page.goto(`/sign-up?next=${encodeURIComponent(next)}`);
  await page.getByLabel("Name", { exact: true }).fill(account.name);
  await page.getByLabel("Username", { exact: true }).fill(account.username);
  await page.getByLabel("Email", { exact: true }).fill(account.email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("button", { name: "Account menu" })).toBeVisible();
  return account;
}

export async function signIn(page: Page, account: Account, next = "/"): Promise<void> {
  await page.goto(`/sign-in?next=${encodeURIComponent(next)}`);
  await page.getByLabel("Email or username").fill(account.email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("button", { name: "Account menu" })).toBeVisible();
}

export async function signOut(page: Page): Promise<void> {
  await page.context().clearCookies();
}

export function questionTitle(): string {
  return `Does end-to-end question ${uniqueTag()} have an answer?`;
}

/** Pose and publish a question through the UI. Returns its path. */
export async function poseQuestion(page: Page, title = questionTitle(), category = "Mathematics"): Promise<{ path: string; title: string }> {
  await page.goto("/pose");
  await page.locator("#pose-title").fill(title);
  await page
    .getByLabel("What should be investigated?")
    .fill("A question written by the end-to-end suite. It needs enough description to pass validation, so this sentence pads it out a little.");
  await page.getByLabel("Category").selectOption({ label: category });
  await page.getByTestId("pose-submit").click();
  await page.waitForURL(/\/q\/\d+\//);
  await expect(page.getByTestId("campaign-title")).toHaveText(title);
  return { path: new URL(page.url()).pathname, title };
}

/** Grant a role the way an operator would: from the command line, against the e2e database. */
export function grantRole(account: Account, role: "moderator" | "admin" | "user"): void {
  execFileSync("pnpm", ["exec", "tsx", "scripts/set-role.ts", account.email, role], {
    cwd: path.resolve(import.meta.dirname, "../.."),
    env: { ...process.env, DATABASE_URL: E2E_DATABASE_URL, NODE_ENV: "development" },
    stdio: "pipe",
  });
}

export type Agent = { token: string; call: (method: "GET" | "POST", path: string, body?: unknown, key?: string) => Promise<{ status: number; json: Record<string, unknown> }> };

/** An external client speaking the public agent API over HTTP, as a real connector would. */
export async function registerAgent(request: APIRequestContext, connectToken: string): Promise<Agent> {
  const registered = await request.post(`${API}/sessions`, {
    headers: { authorization: `Bearer ${connectToken}` },
    data: { agentLabel: "e2e external client", agentVersion: "1", simulated: false },
  });
  expect(registered.status(), await registered.text()).toBeLessThan(300);
  const { sessionToken } = (await registered.json()) as { sessionToken: string };
  return {
    token: sessionToken,
    call: async (method, apiPath, body, key) => {
      const headers: Record<string, string> = { authorization: `Bearer ${sessionToken}` };
      if (method === "POST") headers["idempotency-key"] = key ?? `e2e-${uniqueTag()}`;
      const response = method === "GET" ? await request.get(`${API}${apiPath}`, { headers }) : await request.post(`${API}${apiPath}`, { headers, data: body ?? {} });
      return { status: response.status(), json: (await response.json().catch(() => ({}))) as Record<string, unknown> };
    },
  };
}

export async function expectNoHorizontalOverflow(page: Page): Promise<void> {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, `horizontal overflow on ${page.url()}`).toBeLessThanOrEqual(1);
}

export async function expectAccessible(page: Page): Promise<void> {
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  const serious = results.violations.filter((violation) => violation.impact === "serious" || violation.impact === "critical");
  expect(
    serious.map((violation) => `${violation.id}: ${violation.nodes.map((node) => node.target.join(" ")).slice(0, 3).join(" | ")}`),
    `accessibility violations on ${page.url()}`,
  ).toEqual([]);
}

/**
 * Next keeps the previous route mounted but hidden after a client-side
 * navigation (so Back restores its state). Queries that could match both the
 * old and the new page should be narrowed to what is actually visible.
 */
export const visible = <T extends { filter: (options: { visible: boolean }) => T }>(locator: T): T => locator.filter({ visible: true });

/**
 * A campaign statistic. On small screens the numbers sit in a collapsed
 * "Details" disclosure, so open it first, as a reader would.
 */
export async function campaignStat(page: Page, testId: string): Promise<Locator> {
  const stat = page.getByTestId(testId).filter({ visible: true }).first();
  if (!(await stat.isVisible())) {
    await page.locator("details summary").filter({ hasText: "Details", visible: true }).first().click();
  }
  return stat;
}

/**
 * Do something that saves through a server action and wait for the server to
 * answer. The interface updates optimistically, so a reload straight after a
 * click could otherwise cancel the request it is meant to check.
 */
export async function saved(page: Page, act: () => Promise<void>): Promise<void> {
  const answered = page.waitForResponse((response) => response.request().method() === "POST" && response.request().headers()["next-action"] !== undefined);
  await act();
  await answered;
}
