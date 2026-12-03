import { expect, test } from "@playwright/test";
import { expectNoHorizontalOverflow } from "./helpers";

const WIDTHS = [390, 820, 1440, 1920];

test.describe("responsive layout (criterion 24)", () => {
  for (const width of WIDTHS) {
    test(`no horizontal scrolling at ${width}px`, async ({ page, isMobile }) => {
      test.skip(isMobile && width !== 390, "the mobile project covers the phone width");
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/");
      await expectNoHorizontalOverflow(page);
      await page.getByTestId("feed-row").first().getByRole("link").first().click();
      await expect(page.getByTestId("campaign-title")).toBeVisible();
      const base = new URL(page.url()).pathname;
      for (const tab of ["", "/activity", "/findings", "/tasks", "/contributors"]) {
        await page.goto(`${base}${tab}`);
        await expectNoHorizontalOverflow(page);
      }
      for (const path of ["/explore", "/leaderboard", "/breakthroughs", "/about", "/pose", "/search?q=prime"]) {
        await page.goto(path);
        await expectNoHorizontalOverflow(page);
      }
    });
  }

  test("phones get a menu and a sticky contribute action; desktops get the side panel", async ({ page }) => {
    const width = page.viewportSize()?.width ?? 1440;
    await page.goto("/");
    if (width < 768) {
      await page.getByRole("button", { name: "Open menu" }).click();
      await expect(page.getByRole("navigation", { name: "Primary" }).getByRole("link", { name: "Leaderboard" })).toBeVisible();
      await page.getByRole("button", { name: "Close menu" }).click();
    } else {
      await expect(page.getByRole("navigation", { name: "Primary" }).getByRole("link", { name: "Leaderboard" })).toBeVisible();
    }
    await page.getByTestId("feed-row").first().getByRole("link").first().click();
    await expect(page.getByTestId("campaign-title")).toBeVisible();
    if (width < 1024) {
      await expect(page.getByTestId("contribute-cta-mobile")).toBeInViewport();
      await page.mouse.wheel(0, 1200);
      await expect(page.getByTestId("contribute-cta-mobile")).toBeInViewport();
    } else {
      await expect(page.getByTestId("contribute-cta")).toBeVisible();
    }
  });

  test("the keyboard reaches the main content first", async ({ page, isMobile }) => {
    test.skip(isMobile);
    await page.goto("/");
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: /Skip to/i })).toBeFocused();
  });
});
