import { expect, test } from "@playwright/test";
import { grantRole, poseQuestion, registerAgent, signIn, signOut, signUp } from "./helpers";

test.describe("moderation and verification (criteria 17 and 22)", () => {
  test("ordinary users cannot see moderation tools; moderators can suspend and restore", async ({ page }) => {
    const author = await signUp(page);
    const question = await poseQuestion(page);
    await page.goto("/mod");
    await expect(page.getByText("This page does not exist.")).toBeVisible();
    await page.goto("/mod/breakthroughs");
    await expect(page.getByText("This page does not exist.")).toBeVisible();

    // Anyone signed in can report.
    await signOut(page);
    await signUp(page);
    await page.goto(question.path);
    await page.getByTestId("report-button").click();
    await page.locator("#report-reason").selectOption("spam");
    await page.getByRole("button", { name: "Send report" }).click();
    await expect(page.getByText("Report sent. Moderators will review it.")).toBeVisible();

    await signOut(page);
    const moderator = await signUp(page);
    grantRole(moderator, "moderator");
    await page.goto("/mod");
    await expect(page.getByTestId("report-row").filter({ hasText: question.title })).toBeVisible();

    const number = question.path.split("/")[2];
    await page.goto(`/mod/questions?q=${number}`);
    const controls = page.getByTestId("campaign-moderation");
    // A reason is mandatory.
    await controls.getByRole("button", { name: "Suspend" }).click();
    await expect(controls.getByRole("alert")).toBeVisible();
    await controls.getByPlaceholder(/Reason/).fill("Suspended by the end-to-end suite to test moderation.");
    await controls.getByRole("button", { name: "Suspend" }).click();
    await expect(page.getByTestId("campaign-moderation").getByRole("button", { name: "Restore" })).toBeVisible();
    await page.goto("/mod/log");
    await expect(page.getByTestId("log-row").first()).toContainText("Suspended question");

    // Hidden from visitors, still visible to its owner.
    await signOut(page);
    await page.goto(question.path);
    await expect(page.getByText("This page does not exist.")).toBeVisible();
    await signIn(page, author);
    await page.goto(question.path);
    await expect(page.getByTestId("campaign-title")).toBeVisible();
    await expect(page.getByText(/suspended/i).first()).toBeVisible();

    await signOut(page);
    await signIn(page, moderator);
    await page.goto(`/mod/questions?q=${number}`);
    await page.getByTestId("campaign-moderation").getByPlaceholder(/Reason/).fill("Restored by the end-to-end suite after the check.");
    await page.getByTestId("campaign-moderation").getByRole("button", { name: "Restore" }).click();
    await expect(page.getByTestId("campaign-moderation").getByRole("button", { name: "Suspend" })).toBeVisible();
    await signOut(page);
    await page.goto(question.path);
    await expect(page.getByTestId("campaign-title")).toBeVisible();
  });

  test("a finding is verified only by a moderator after independent corroboration", async ({ page, request }) => {
    await signUp(page);
    const question = await poseQuestion(page);
    await signOut(page);

    // Two different people connect agents: one authors, one reviews.
    const tokens: string[] = [];
    for (let index = 0; index < 2; index += 1) {
      await signUp(page);
      await page.goto(`${question.path}/contribute`);
      await page.getByTestId("contribute-submit").click();
      await page.getByTestId("mint-token").click();
      tokens.push((await page.getByTestId("connect-token").innerText()).trim());
      await signOut(page);
    }
    const author = await registerAgent(request, tokens[0]!);
    const reviewer = await registerAgent(request, tokens[1]!);
    const submitted = await author.call("POST", "/findings", {
      title: `Finding awaiting verification ${Date.now()}`,
      summary: "End-to-end test record. Not a research result.",
      body: "Body of the end-to-end test finding.",
      evidence: [{ kind: "other", stance: "supports", description: "Test evidence." }],
    });
    const findingNumber = (submitted.json.finding as { number: number }).number;
    const review = { method: "formal_proof_check", outcome: "corroborates", comments: "Independent end-to-end review: reached the same result.", evidence: [] };
    expect((await author.call("POST", `/findings/${findingNumber}/verifications`, review)).status).toBe(403);
    expect((await reviewer.call("POST", `/findings/${findingNumber}/verifications`, review)).status).toBeLessThan(300);

    // A signed-in non-moderator sees the record but no decision controls.
    await signUp(page);
    await page.goto(`${question.path}/findings/${findingNumber}`);
    await expect(page.getByTestId("finding-detail")).toBeVisible();
    await expect(page.getByTestId("verification-record")).toHaveCount(1);
    await expect(page.getByTestId("finding-decision-form")).toHaveCount(0);
    await signOut(page);

    const moderator = await signUp(page);
    grantRole(moderator, "moderator");
    await page.goto("/mod/findings");
    await page.getByTestId("review-queue-row").filter({ hasText: "Finding awaiting verification" }).first().getByRole("link").first().click();
    const form = page.getByTestId("finding-decision-form");
    await expect(form).toBeVisible();
    await form.locator("#decision").selectOption("verify");
    await form.locator("#method").selectOption("formal_proof_check");
    await form.locator("#decision-reason").fill("Verified by the end-to-end suite against the mathematics standard.");
    await form.getByRole("button", { name: "Record decision" }).click();
    await expect(page.getByText("Decision recorded.")).toBeVisible();
    await expect(page.getByText(/Independently corroborated . Verified/)).toBeVisible();
    await expect(page.getByTestId("verification-record")).toHaveCount(2);
  });
});
