import { expect, test } from "./fixtures";

test("analysis limits persist and clamp", async ({ page, consoleErrors }) => {
  void consoleErrors;
  await page.goto("/settings");
  const field = page.getByLabel("Commits to fetch");
  await field.fill("50000");
  await field.press("Enter");
  await expect(field).toHaveValue("10000");
  await page.reload();
  await expect(page.getByLabel("Commits to fetch")).toHaveValue("10000");
  await page.getByRole("button", { name: "Reset to defaults" }).click();
  await expect(page.getByLabel("Commits to fetch")).toHaveValue("1000");
});

test("delete all local data asks for a second click", async ({ page, consoleErrors }) => {
  void consoleErrors;
  await page.goto("/settings");
  const btn = page.getByRole("button", { name: "Delete all local data" });
  await btn.click();
  const confirm = page.getByRole("button", { name: "Click again to delete everything" });
  await expect(confirm).toBeVisible();
  await confirm.click();
  await expect(page.getByText(/Everything GitStory stored in this browser was deleted/)).toBeVisible();
});

test("shows a clear message when sign-in isn't configured", async ({ page }) => {
  await page.goto("/settings?auth=not-configured");
  await expect(page.getByText("Sign-in isn't configured on this server.").first()).toBeVisible();
});
