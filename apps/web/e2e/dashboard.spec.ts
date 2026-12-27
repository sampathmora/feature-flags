import { expect, test } from "@playwright/test";
import fs from "node:fs";

test("create segment, target a flag, evaluate playground, and kill-switch", async ({ page }) => {
  const consoleErrors: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });
  page.on("pageerror", (err) => consoleErrors.push(err.message));
  page.on("response", (response) => {
    if (response.status() >= 400) {
      consoleErrors.push(`${response.status()} ${response.url()}`);
    }
  });

  const suffix = Date.now().toString(36);
  const segmentKey = `e2e-testers-${suffix}`;
  const flagKey = `e2e-feature-${suffix}`;
  const matchingUser = `e2e-user-${suffix}`;
  const otherUser = `other-user-${suffix}`;

  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Flags" })).toBeVisible();

  await page.getByRole("link", { name: "Segments" }).click();
  await page.getByTestId("segment-key").fill(segmentKey);
  await page.getByTestId("segment-name").fill("E2E testers");
  await page.getByTestId("segment-included").fill(matchingUser);
  await page.getByTestId("save-segment").click();
  await expect(page.getByText(segmentKey, { exact: true })).toBeVisible();

  await page.getByRole("link", { name: "Flags" }).click();
  await page.getByTestId("create-flag").click();
  await page.getByTestId("flag-type").selectOption("boolean");
  await page.getByTestId("flag-key").fill(flagKey);
  await page.getByTestId("flag-name").fill("E2E feature");
  await page.getByTestId("add-rule").click();
  await expect(page.getByTestId("clause-segment").locator(`option[value="${segmentKey}"]`)).toHaveCount(1);
  await page.getByTestId("clause-segment").selectOption(segmentKey);
  await page.getByTestId("save-flag").click();
  await expect(page).toHaveURL(new RegExp(`/flags/${flagKey}`));

  await page.getByTestId("editor-toggle").click();
  await page.getByTestId("confirm-toggle").click();
  await expect(page.getByTestId("editor-toggle")).toHaveAttribute("aria-checked", "true");

  await page.getByRole("button", { name: "Edit as JSON" }).click();
  await page.getByTestId("playground-targeting-key").fill(matchingUser);
  await page.getByTestId("playground-attributes").fill("{}");
  await page.getByTestId("playground-evaluate").click();
  await expect(page.getByTestId("playground-value")).toHaveText("true");
  await expect(page.getByTestId("playground-reason-code")).toHaveText("TARGETING_MATCH");

  await page.getByTestId("playground-targeting-key").fill(otherUser);
  await page.getByTestId("playground-evaluate").click();
  await expect(page.getByTestId("playground-value")).toHaveText("false");

  await page.getByTestId("editor-toggle").click();
  await page.getByTestId("confirm-toggle").click();
  await expect(page.getByTestId("editor-toggle")).toHaveAttribute("aria-checked", "false");
  await page.getByTestId("playground-targeting-key").fill(matchingUser);
  await page.getByTestId("playground-evaluate").click();
  await expect(page.getByTestId("playground-value")).toHaveText("false");
  await expect(page.getByTestId("playground-reason-code")).toHaveText("DISABLED");

  fs.mkdirSync("/opt/cursor/artifacts", { recursive: true });
  await page.screenshot({ path: "/opt/cursor/artifacts/feature_flags_dashboard.png", fullPage: true });

  expect(consoleErrors, consoleErrors.join("\n")).toEqual([]);
});
