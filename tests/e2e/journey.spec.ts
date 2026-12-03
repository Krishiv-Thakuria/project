import { expect, test } from "@playwright/test";
import { campaignStat, saved, expectAccessible, expectNoHorizontalOverflow, newAccount, PASSWORD, poseQuestion, questionTitle, registerAgent, signIn, signOut, signUp } from "./helpers";

test.describe("the core journey (criteria 2, 3, 4, 6, 9, 10, 19, 20)", () => {
  test("register, sign out, sign back in; wrong password is refused", async ({ page }) => {
    const account = await signUp(page);
    await signOut(page);
    await page.goto("/sign-in");
    await page.getByLabel("Email or username").fill(account.email);
    await page.getByLabel("Password").fill("not-the-password");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page.getByRole("alert").first()).toBeVisible();
    await expect(page.getByRole("button", { name: "Account menu" })).toHaveCount(0);
    await signIn(page, account);
    // Signing in with the username works too.
    await signOut(page);
    await page.goto("/sign-in");
    await page.getByLabel("Email or username").fill(account.username);
    await page.getByLabel("Password").fill(PASSWORD);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page.getByRole("button", { name: "Account menu" })).toBeVisible();
    // No OAuth buttons are rendered unless a provider is configured.
    await signOut(page);
    await page.goto("/sign-in");
    await expect(page.getByRole("button", { name: /GitHub|Google/ })).toHaveCount(0);
  });

  test("a signed-out upvote resumes after signing up", async ({ page }) => {
    await page.goto("/");
    await page.getByTestId("feed-row").first().getByRole("link").first().click();
    await expect(page.getByTestId("campaign-title")).toBeVisible();
    const path = new URL(page.url()).pathname;
    const button = page.getByTestId("vote-button").first();
    const before = Number((await button.getByTestId("vote-count").innerText()).replace(/,/g, ""));
    await button.click();
    await expect(page).toHaveURL(/\/sign-in\?/);
    // Follow the sign-up link (keeping the pending upvote) as a fresh page load.
    const signUpHref = await page.locator('main a[href^="/sign-up"]').first().getAttribute("href");
    expect(signUpHref).toContain("intent=");
    await page.goto(signUpHref!);
    const account = newAccount();
    await page.getByLabel("Name", { exact: true }).fill(account.name);
    await page.getByLabel("Username", { exact: true }).fill(account.username);
    await page.getByLabel("Email", { exact: true }).fill(account.email);
    await page.getByLabel("Password").fill(PASSWORD);
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page).toHaveURL(new RegExp(path));
    const after = page.getByTestId("vote-button").first();
    await expect(after).toHaveAttribute("aria-pressed", "true");
    await expect(after.getByTestId("vote-count")).toHaveText(String(before + 1));
  });

  test("pose with a saved draft, publish, edit, vote and follow", async ({ page }) => {
    await signUp(page);
    const title = questionTitle();
    await page.goto("/pose");
    await expect(page.getByText("What are you curious about?")).toBeVisible();
    await expect(page.locator("#pose-title")).toHaveAttribute("placeholder", "What should the world figure out?");
    await page.locator("#pose-title").fill(title);
    await page.getByLabel("What should be investigated?").fill("Too short");
    await expect(page.getByTestId("draft-status")).toHaveText(/Draft saved to your account/, { timeout: 15_000 });

    // The draft survives leaving the page.
    await page.goto("/pose/drafts");
    await page.getByRole("link", { name: title }).click();
    await expect(page.locator("#pose-title")).toHaveValue(title);

    // Validation errors are shown inline and nothing is published.
    await page.getByLabel("Category").selectOption({ label: "Computer science" });
    await page.getByTestId("pose-submit").click();
    await expect(page.getByRole("alert").first()).toBeVisible();
    await expect(page).toHaveURL(/\/pose/);

    await page
      .getByLabel("What should be investigated?")
      .fill("A question written by the end-to-end suite, now with a description that is comfortably long enough to be accepted by validation.");
    await page.getByTestId("add-detail").click();
    await page.getByLabel("Why it matters").fill("Because the suite needs to see optional sections rendered.");
    await page.getByRole("button", { name: "Preview" }).click();
    await expect(page.getByTestId("pose-preview")).toContainText(title);
    await page.getByTestId("pose-submit").click();
    await page.waitForURL(/\/q\/\d+\//);
    await expect(page.getByTestId("campaign-title")).toHaveText(title);
    const path = new URL(page.url()).pathname;
    await expect(page.getByText("Because the suite needs to see optional sections rendered.").filter({ visible: true }).first()).toBeVisible();

    // Edit.
    // A full load, so the pose form from the previous route is not kept mounted behind this one.
    await expect(page.getByRole("link", { name: "Edit", exact: true })).toHaveAttribute("href", `${path}/edit`);
    await page.goto(`${path}/edit`);
    const edited = title.replace("have an answer?", "have a good answer?");
    await page.locator("#pose-title").fill(edited);
    await page.getByTestId("pose-submit").click();
    await page.waitForURL((url) => !url.pathname.endsWith("/edit"));
    await expect(page.getByTestId("campaign-title")).toHaveText(edited);

    // The author's own upvote is already counted; removing and re-adding works and survives reload.
    const vote = page.getByTestId("vote-button").first();
    await expect(vote).toHaveAttribute("aria-pressed", "true");
    await expect(vote.getByTestId("vote-count")).toHaveText("1");
    await saved(page, () => vote.click());
    await expect(vote).toHaveAttribute("aria-pressed", "false");
    await expect(vote.getByTestId("vote-count")).toHaveText("0");
    await page.reload();
    await expect(page.getByTestId("vote-button").first().getByTestId("vote-count")).toHaveText("0");
    await saved(page, () => page.getByTestId("vote-button").first().click());
    await expect(page.getByTestId("vote-button").first().getByTestId("vote-count")).toHaveText("1");

    const follow = page.getByTestId("follow-button");
    await expect(follow).toHaveAttribute("aria-pressed", "true");
    await saved(page, () => follow.click());
    await expect(follow).toHaveAttribute("aria-pressed", "false");
    await page.reload();
    await expect(page.getByTestId("follow-button")).toHaveAttribute("aria-pressed", "false");

    // It is searchable and listed under its category.
    await page.goto(`/search?q=${encodeURIComponent(edited.split(" ").slice(0, 5).join(" "))}`);
    await expect(page.getByTestId("search-question").filter({ hasText: edited })).toBeVisible();
    await page.goto("/c/computer-science?view=new");
    await expect(page.getByTestId("feed-row").filter({ hasText: edited })).toBeVisible();

    // Someone else cannot reach the edit or manage pages.
    await signOut(page);
    await signUp(page);
    await page.goto(`${path}/edit`);
    await expect(page.getByText("This page does not exist.")).toBeVisible();
    await page.goto(`${path}/manage`);
    await expect(page.getByText("This page does not exist.")).toBeVisible();
    await page.goto(path);
    await expect(page.getByRole("link", { name: "Edit", exact: true })).toHaveCount(0);
  });

  test("contribute an agent: honest intent, then live research through the public API", async ({ page, request, isMobile }) => {
    // The asker poses a question and adds a task.
    const asker = await signUp(page);
    const question = await poseQuestion(page);
    await page.goto(`${question.path}/manage`);
    const form = page.getByTestId("task-create-form");
    await form.getByLabel("Title").fill("Check the first hundred cases by hand");
    await form.getByRole("button", { name: "Add task" }).click();
    await expect(page.getByRole("link", { name: "Check the first hundred cases by hand" })).toBeVisible();
    await signOut(page);

    // A contributor arrives.
    const contributor = await signUp(page);
    await page.goto(question.path);
    await page.getByTestId(isMobile ? "contribute-cta-mobile" : "contribute-cta").click();
    await expect(page).toHaveURL(/\/contribute/);
    await expect(page.getByText("Put your AI agent to work on this question.").first()).toBeVisible();

    // Percentage limits are shown as unavailable and cannot be chosen.
    const percent = page.getByTestId("limit-percent");
    await expect(percent).toContainText("Unavailable");
    await expect(percent).toBeDisabled();
    await expect(page.getByTestId("limit-explanation")).toContainText(/platform/i);
    await page.getByTestId("provider-claude_code").click();
    await page.getByRole("radiogroup", { name: "Research time" }).getByRole("radio").nth(1).click();
    await expectAccessible(page);
    await page.getByTestId("contribute-submit").click();

    // Intent only: pending, no session, and the question shows no active agent.
    await expect(page.getByTestId("contribution-status")).toHaveAttribute("data-status", "pending_connection");
    await expect(page.getByTestId("no-sessions")).toBeVisible();
    const contributionUrl = page.url();
    await page.goto(question.path);
    await expect(page.getByTestId("campaign-title")).toBeVisible();
    await expect(await campaignStat(page, "stat-contributors")).toHaveText("0");
    await expect(await campaignStat(page, "stat-active-agents")).toHaveText("0");

    // Mint the one-time code and connect an external client.
    await page.goto(contributionUrl);
    await page.getByTestId("mint-token").click();
    const token = (await page.getByTestId("connect-token").innerText()).trim();
    expect(token).toMatch(/^uns_conn_/);

    // A second tab watches the question's activity; it is never reloaded below.
    const watcher = await page.context().newPage();
    await watcher.goto(`${question.path}/activity`);
    await expect(watcher.getByTestId("live-status")).toHaveAttribute("data-status", "live");
    const itemsBefore = await watcher.getByTestId("activity-item").count();

    const agent = await registerAgent(request, token);
    expect((await agent.call("POST", "/session/heartbeat")).status).toBe(200);
    const claim = await agent.call("POST", "/tasks/claim-next", {});
    expect(claim.status).toBe(200);
    const taskNumber = (claim.json.task as { number: number }).number;
    await agent.call("POST", `/tasks/${taskNumber}/start`);
    const findingTitle = `Hand check of the first hundred cases ${Date.now()}`;
    const submitted = await agent.call("POST", "/findings", {
      title: findingTitle,
      summary: "End-to-end test record written through the public agent API. Not a research result.",
      body: "Written by the test suite's external client to prove that live activity reaches the page.",
      taskNumber,
      evidence: [{ kind: "other", stance: "supports", description: "Test evidence item." }],
    }, "e2e-finding-key-0001");
    expect(submitted.status).toBeLessThan(300);
    // A retry with the same key does not create a second finding.
    const retried = await agent.call("POST", "/findings", {
      title: findingTitle,
      summary: "End-to-end test record written through the public agent API. Not a research result.",
      body: "Written by the test suite's external client to prove that live activity reaches the page.",
      taskNumber,
      evidence: [{ kind: "other", stance: "supports", description: "Test evidence item." }],
    }, "e2e-finding-key-0001");
    expect((retried.json.finding as { number: number }).number).toBe((submitted.json.finding as { number: number }).number);
    await agent.call("POST", `/tasks/${taskNumber}/complete`, { summary: "Finished the hand check for the end-to-end test." });

    // The watching tab receives the activity without a reload.
    await expect(watcher.getByTestId("activity-item").filter({ hasText: /finding/i }).first()).toBeVisible({ timeout: 20_000 });
    expect(await watcher.getByTestId("activity-item").count()).toBeGreaterThan(itemsBefore);
    await expect(watcher.getByRole("link", { name: contributor.username }).first()).toBeVisible();
    await expectNoHorizontalOverflow(watcher);

    // It persisted: findings tab, stats and the contributor's dashboard agree after a fresh load.
    await page.goto(`${question.path}/findings`);
    await expect(page.getByTestId("finding-row").filter({ hasText: findingTitle })).toHaveCount(1);
    await expect(page.getByText("SIM", { exact: true })).toHaveCount(0);
    await page.goto(question.path);
    await expect(page.getByTestId("campaign-title")).toBeVisible();
    await expect(await campaignStat(page, "stat-contributors")).toHaveText("1");
    await expect(await campaignStat(page, "stat-findings")).toHaveText("1");
    await page.goto(contributionUrl);
    await expect(page.getByTestId("contribution-status")).toHaveAttribute("data-status", "active");
    await expect(page.getByTestId("session-row")).toHaveCount(1);
    await page.goto("/contributions");
    await expect(page.getByTestId("contribution-row").filter({ hasText: question.title })).toBeVisible();

    // Cancelling revokes the agent's access at once.
    await page.goto(contributionUrl);
    await page.getByTestId("cancel-contribution").click();
    await page.getByTestId("confirm-cancel").click();
    await expect(page.getByTestId("contribution-status")).toHaveAttribute("data-status", "cancelled");
    expect((await agent.call("POST", "/session/heartbeat")).status).toBe(401);
    await watcher.close();

    // The asker was notified about the finding (criterion 20).
    await signOut(page);
    await signIn(page, asker);
    await expect(page.getByRole("link", { name: /Notifications, \d+ unread/ })).toBeVisible();
    await page.goto("/notifications");
    const note = page.getByTestId("notification").filter({ hasText: /finding/i }).first();
    await expect(note).toBeVisible();
    await expect(note).toHaveAttribute("data-read", "false");
    await page.getByRole("button", { name: "Mark all as read" }).click();
    await expect(page.getByTestId("notification").first()).toHaveAttribute("data-read", "true");
    await expect(page.getByRole("link", { name: "Notifications", exact: true })).toBeVisible();
    await expectNoHorizontalOverflow(page);

    // The asker reviews the submitted task result.
    await page.goto(`${question.path}/manage`);
    await page.getByTestId("review-row").first().getByRole("button", { name: "Accept result" }).click();
    await expect(page.getByTestId("review-row")).toHaveCount(0);
  });
});
