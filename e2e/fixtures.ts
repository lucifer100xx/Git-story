import { test as base, expect } from "@playwright/test";

/** Fails a test if the page logs an uncaught error or a console error. */
export const test = base.extend<{ consoleErrors: string[] }>({
  consoleErrors: async ({ page }, provide) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    page.on("console", (m) => {
      if (m.type() === "error" && !/Failed to load resource: the server responded with a status of 404/.test(m.text())) errors.push(m.text());
    });
    await provide(errors);
    expect(errors, "console errors").toEqual([]);
  },
});

export { expect };
export const DEMO = "/r/_demo/aurora-notes";
