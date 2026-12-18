import { DEMO, expect, test } from "./fixtures";

test("mobile navigation opens the section menu", async ({ page, consoleErrors }) => {
  void consoleErrors;
  await page.goto(DEMO);
  await page.getByRole("button", { name: /open navigation|menu/i }).click();
  await page.getByRole("link", { name: "Timeline" }).click();
  await expect(page).toHaveURL(`${DEMO}/timeline`);
});
