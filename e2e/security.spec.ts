import { expect, test } from "@playwright/test";

test("API rejects unknown operations", async ({ request }) => {
  const res = await request.get("/api/github/evil?owner=a&repo=b");
  expect(res.status()).toBe(404);
});

test("API rejects malformed repository names", async ({ request }) => {
  for (const q of ["owner=..&repo=x", "owner=a/b&repo=c", "owner=a&repo=..", "owner=-bad&repo=x", "owner=a&repo=b%0Ac"]) {
    const res = await request.get(`/api/github/repo?${q}`);
    expect(res.status(), q).toBe(400);
  }
});

test("API never echoes credentials and is not shared-cacheable on errors", async ({ request }) => {
  const res = await request.get("/api/github/repo?owner=..&repo=x");
  expect(res.headers()["cache-control"]).toContain("no-store");
  expect(await res.text()).not.toMatch(/token|secret/i);
});

test("session endpoint reports no user without a cookie", async ({ request }) => {
  const res = await request.get("/api/auth/session");
  const body = await res.json();
  expect(body.user).toBeNull();
  expect(JSON.stringify(body)).not.toMatch(/access|refresh/i);
});

test("login refuses open redirects", async ({ request }) => {
  const res = await request.get("/api/auth/login?returnTo=https://evil.example.com", { maxRedirects: 0 });
  expect(res.status()).toBeGreaterThanOrEqual(300);
  expect(res.status()).toBeLessThan(400);
  expect(res.headers()["location"]).not.toContain("evil.example.com");
});

test("logout rejects cross-site posts", async ({ request }) => {
  const res = await request.post("/api/auth/logout", { headers: { origin: "https://evil.example.com" } });
  expect(res.status()).toBe(403);
});

test("security headers are set", async ({ request }) => {
  const res = await request.get("/");
  const h = res.headers();
  expect(h["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(h["x-content-type-options"]).toBe("nosniff");
  expect(h["referrer-policy"]).toBeTruthy();
});
