import { DEMO, expect, test } from "./fixtures";

test("overview shows metadata, coverage and charts", async ({ page, consoleErrors }) => {
  void consoleErrors;
  await page.goto(DEMO);
  await expect(page.getByRole("heading", { name: "aurora-notes" }).first()).toBeVisible();
  await expect(page.getByText("Stars").first()).toBeVisible();
  await expect(page.getByText(/coverage/i).first()).toBeVisible();
});

test("story lists chapters and marks inferred themes", async ({ page, consoleErrors }) => {
  void consoleErrors;
  await page.goto(`${DEMO}/story`);
  await expect(page.getByText("Chapter 1").first()).toBeVisible();
  await expect(page.getByText("Inferred").first()).toBeVisible();
});

test("timeline filters narrow the list", async ({ page, consoleErrors }) => {
  void consoleErrors;
  await page.goto(`${DEMO}/timeline`);
  const counter = page.getByText(/^Showing [\d,]+ commits?/);
  await expect(counter).toBeVisible();
  const before = Number((await counter.innerText()).match(/[\d,]+/)![0].replace(/,/g, ""));
  await page.getByLabel("Search messages or SHA").fill("fix");
  await expect(async () => {
    const after = Number((await counter.innerText()).match(/[\d,]+/)![0].replace(/,/g, ""));
    expect(after).toBeGreaterThan(0);
    expect(after).toBeLessThan(before);
  }).toPass();
});

test("branch graph draws commit nodes", async ({ page, consoleErrors }) => {
  void consoleErrors;
  await page.goto(`${DEMO}/graph`);
  await expect(page.locator(".react-flow__node").first()).toBeVisible();
  expect(await page.locator(".react-flow__node").count()).toBeGreaterThan(10);
});

for (const section of ["contributors", "code", "releases", "health"]) {
  test(`${section} page renders without errors`, async ({ page, consoleErrors }) => {
    void consoleErrors;
    await page.goto(`${DEMO}/${section}`);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  });
}

test("health page states what the checks can't prove", async ({ page }) => {
  await page.goto(`${DEMO}/health`);
  await expect(page.getByText(/don.t prove that the code is correct, secure or reliable/)).toBeVisible();
});

test("presentation mode moves with the keyboard", async ({ page, consoleErrors }) => {
  void consoleErrors;
  await page.goto(`${DEMO}/present`);
  await expect(page.getByText(/^1 \/ \d+$/)).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByText(/^2 \/ \d+$/)).toBeVisible();
  await page.keyboard.press("End");
  const total = (await page.getByText(/^\d+ \/ \d+$/).innerText()).split(" / ")[1];
  await expect(page.getByText(`${total} / ${total}`)).toBeVisible();
  await expect(page.getByText("Current project status")).toBeVisible();
  await page.keyboard.press("Home");
  await expect(page.getByText(/^1 \/ \d+$/)).toBeVisible();
});

test("compare works with the demo on both sides", async ({ page, consoleErrors }) => {
  void consoleErrors;
  await page.goto("/compare?a=_demo/aurora-notes&b=_demo/aurora-notes");
  await expect(page.getByRole("table")).toBeVisible();
  await expect(page.getByText("Data limitations")).toBeVisible();
});
