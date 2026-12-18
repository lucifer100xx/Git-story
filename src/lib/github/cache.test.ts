import { describe, expect, it } from "vitest";
import { InflightDeduper, LruCache } from "./cache";
import { normalizeCommit, parseLink } from "./normalize";

describe("LruCache", () => {
  it("expires and evicts", () => {
    let t = 0;
    const c = new LruCache<string>(2, 1_000_000, () => t);
    c.set("a", "A", { etag: "x", ttlMs: 10, staleMs: 100, size: 1 });
    expect(c.isFresh(c.get("a")!)).toBe(true);
    t = 20;
    expect(c.isFresh(c.get("a")!)).toBe(false);
    c.set("b", "B", { etag: null, ttlMs: 10, size: 1 });
    c.set("c", "C", { etag: null, ttlMs: 10, size: 1 });
    expect(c.get("a")).toBeUndefined();
    expect(c.size).toBe(2);
    t = 100_000_000;
    expect(c.get("b")).toBeUndefined();
  });
});

describe("InflightDeduper", () => {
  it("shares concurrent calls", async () => {
    const d = new InflightDeduper<number>();
    let calls = 0;
    const fn = () => new Promise<number>((r) => setTimeout(() => r(++calls), 5));
    const [x, y] = await Promise.all([d.run("k", fn), d.run("k", fn)]);
    expect(x).toBe(1);
    expect(y).toBe(1);
    expect(await d.run("k", fn)).toBe(2);
  });
});

describe("normalizers", () => {
  it("parses Link headers", () => {
    const h = '<https://api.github.com/repositories/1/commits?per_page=1&page=2>; rel="next", <https://api.github.com/repositories/1/commits?per_page=1&page=3456>; rel="last"';
    expect(parseLink(h)).toEqual({ next: true, lastPage: 3456 });
    expect(parseLink(null)).toEqual({ next: false, lastPage: null });
  });
  it("keeps only needed commit fields and drops emails", () => {
    const c = normalizeCommit({
      sha: "abc",
      parents: [{ sha: "p1" }],
      html_url: "https://github.com/a/b/commit/abc",
      commit: { message: "hi", author: { name: "N", email: "n@example.com", date: "2024-01-01T00:00:00Z" }, committer: { date: "2024-01-02T00:00:00Z" } },
      author: { login: "n", avatar_url: "https://avatars.githubusercontent.com/u/1" },
      stats: { additions: 3, deletions: 1 },
    });
    expect(c).toMatchObject({ sha: "abc", parents: ["p1"], authorLogin: "n", additions: 3, deletions: 1 });
    expect(JSON.stringify(c)).not.toContain("example.com");
  });
});
