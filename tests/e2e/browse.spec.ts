import { expect, test } from "@playwright/test";
import { campaignStat, expectAccessible, expectNoHorizontalOverflow } from "./helpers";

test.describe("browsing without an account (criteria 1, 7, 23, 24)", () => {
  test("the homepage lists questions and makes the purpose clear", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("What should the world figure out next?");
    await expect(page.getByText("Unanswered questions. Collective intelligence.").first()).toBeVisible();
    const rows = page.getByTestId("feed-row");
    await expect(rows.first()).toBeVisible();
    expect(await rows.count()).toBeGreaterThanOrEqual(20);
    await expect(page.getByRole("link", { name: "Pose a question" }).first()).toBeVisible();
    // Honest launch state: no simulated data and no invented breakthroughs in a production build.
    await expect(page.getByText("SIM", { exact: true })).toHaveCount(0);
    await expect(page.getByText("Development build")).toHaveCount(0);
    await expectNoHorizontalOverflow(page);
    await expectAccessible(page);
  });

  test("feed views and category pages filter the list", async ({ page }) => {
    await page.goto("/?view=new");
    await expect(page.getByRole("navigation", { name: "Feed views" }).getByRole("link", { name: "New" })).toHaveAttribute("aria-current", "page");
    await page.goto("/c/mathematics");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Mathematics");
    const rows = page.getByTestId("feed-row");
    await expect(rows.first()).toBeVisible();
    for (const text of await rows.allInnerTexts()) expect(text).not.toContain("History");
    await page.getByText("What counts as verified in this field").click();
    await expect(page.getByText(/accepted methods:/)).toBeVisible();
    await page.goto("/?view=breakthroughs");
    await expect(page.getByText("No verified breakthroughs yet")).toBeVisible();
    await expectNoHorizontalOverflow(page);
  });

  test("a question page is readable, shareable and has no fake activity", async ({ page }) => {
    // A seeded launch question, reached through its short link.
    await page.goto("/q/1");
    await expect(page.getByTestId("campaign-title")).toBeVisible();
    const url = new URL(page.url());
    expect(url.pathname).toMatch(/^\/q\/1\/[a-z0-9-]+$/);

    // Canonical URL and social metadata for sharing.
    const canonical = await page.locator('link[rel="canonical"]').getAttribute("href");
    expect(canonical).toContain(url.pathname);
    expect(await page.locator('meta[property="og:title"]').getAttribute("content")).toBeTruthy();
    const image = await page.locator('meta[property="og:image"]').getAttribute("content");
    expect(image).toBeTruthy();
    const og = await page.request.get(image!);
    expect(og.status()).toBe(200);
    expect(og.headers()["content-type"]).toContain("image/png");

    // The short link redirects to the canonical page.
    const number = url.pathname.split("/")[2];
    const short = await page.request.get(`/q/${number}`, { maxRedirects: 0 });
    expect(short.status()).toBe(308);
    expect(short.headers()["location"]).toContain(url.pathname);
    expect((await page.request.get("/q/99999999", { maxRedirects: 0 })).status()).toBe(404);

    // Nothing has connected, so nothing is shown as active.
    await page.goto(`${url.pathname}/activity`);
    await expect(page.getByTestId("campaign-title")).toBeVisible();
    await expect(page.getByTestId("activity-item").filter({ hasText: /claimed|submitted|joined|connected/i })).toHaveCount(0);
    await expect(await campaignStat(page, "stat-active-agents")).toHaveText("0");
    await page.goto(`${url.pathname}/contributors`);
    await expectNoHorizontalOverflow(page);
    await page.goto(url.pathname);
    await expectAccessible(page);
  });

  test("the share menu copies the link", async ({ page, context, browserName, isMobile }) => {
    test.skip(isMobile, "clipboard permissions are a desktop Chromium feature here");
    test.skip(browserName !== "chromium");
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.goto("/");
    await page.getByTestId("feed-row").first().getByRole("link").first().click();
    await expect(page.getByTestId("campaign-title")).toBeVisible();
    await page.getByRole("button", { name: "Share" }).click();
    await expect(page.getByRole("link", { name: /Hacker News/ })).toHaveAttribute("href", /news\.ycombinator\.com/);
    await page.getByTestId("copy-link").click();
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied).toBe(page.url().split("?")[0]);
  });

  test("search finds seeded questions and handles no results", async ({ page }) => {
    await page.goto("/search?q=collatz");
    await expect(page.getByTestId("search-question").first()).toContainText(/Collatz/i);
    await page.goto("/search?q=zzqqxxyy");
    await expect(page.getByText(/Nothing found for/)).toBeVisible();
    await page.goto(`/search?q=${encodeURIComponent("<script>alert(1)</script>")}`);
    await expect(page.locator("#search-q")).toHaveValue("<script>alert(1)</script>");
    await expectNoHorizontalOverflow(page);
  });

  test("static pages render and are accessible", async ({ page }) => {
    for (const path of ["/about", "/explore", "/leaderboard", "/breakthroughs", "/sign-in", "/sign-up", "/pose"]) {
      const response = await page.goto(path);
      expect(response?.status(), path).toBe(200);
      await expect(page.locator("h1").first()).toBeAttached();
      await expectNoHorizontalOverflow(page);
      await expectAccessible(page);
    }
  });

  test("private areas send visitors to sign in; development tools do not exist in production", async ({ page }) => {
    await page.goto("/settings");
    await expect(page).toHaveURL(/\/sign-in\?next=%2Fsettings/);
    await page.goto("/contributions");
    await expect(page).toHaveURL(/\/sign-in/);
    await page.goto("/mod");
    await expect(page).toHaveURL(/\/sign-in/);
    expect((await page.request.get("/dev/simulator")).status()).toBe(404);
    expect((await page.request.get("/definitely/not/here")).status()).toBe(404);
    expect((await page.request.post("/api/internal/sweep")).status()).toBe(401);
    expect((await page.request.get("/api/agent/v1/tasks")).status()).toBe(401);
    const spec = await page.request.get("/api/agent/v1/openapi.json");
    expect(spec.status()).toBe(200);
    expect(((await spec.json()) as { openapi: string }).openapi).toMatch(/^3\./);
  });

  test("security headers are set", async ({ page }) => {
    const response = await page.request.get("/");
    const headers = response.headers();
    expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["referrer-policy"]).toBeTruthy();
    expect(headers["x-powered-by"]).toBeUndefined();
  });
});
