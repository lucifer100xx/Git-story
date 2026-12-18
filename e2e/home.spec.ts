import { DEMO, expect, test } from "./fixtures";

test("home explains the product and opens the demo", async ({ page, consoleErrors }) => {
  void consoleErrors;
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Every commit has a");
  await page.getByRole("link", { name: "Explore demo" }).click();
  await expect(page).toHaveURL(DEMO);
  await expect(page.getByText("Demo mode.")).toBeVisible();
  await expect(page.getByText("fictional repository")).toBeVisible();
});

test("repository input rejects non-GitHub URLs", async ({ page, consoleErrors }) => {
  void consoleErrors;
  await page.goto("/");
  const input = page.getByLabel("GitHub repository URL");
  await input.fill("https://evil.example.com/owner/repo");
  await input.press("Enter");
  await expect(page.getByRole("alert").filter({ hasText: "Enter a GitHub repository" })).toBeVisible();
  await expect(page).toHaveURL("/");
});

test("repository input accepts a GitHub URL", async ({ page }) => {
  await page.route("**/api/github/**", (route) => route.fulfill({ status: 404, contentType: "application/json", body: JSON.stringify({ error: { code: "not_found", message: "Repository not found, or it is private." } }) }));
  await page.goto("/");
  const input = page.getByLabel("GitHub repository URL");
  await input.fill("https://github.com/some-owner/some-repo.git");
  await input.press("Enter");
  await expect(page).toHaveURL("/r/some-owner/some-repo");
  await expect(page.getByText(/not found/i).first()).toBeVisible();
});
