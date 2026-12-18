import { describe, expect, it } from "vitest";
import { parseRepoInput, safeReturnTo } from "./repo";

describe("parseRepoInput", () => {
  it.each([
    ["vercel/next.js", { owner: "vercel", repo: "next.js" }],
    ["https://github.com/facebook/react", { owner: "facebook", repo: "react" }],
    ["github.com/facebook/react/tree/main/packages", { owner: "facebook", repo: "react" }],
    ["https://www.github.com/a-b/c_d.git", { owner: "a-b", repo: "c_d" }],
    ["git@github.com:torvalds/linux.git", { owner: "torvalds", repo: "linux" }],
    ["  owner/repo/  ", { owner: "owner", repo: "repo" }],
  ])("parses %s", (input, expected) => {
    expect(parseRepoInput(input)).toEqual(expected);
  });

  it.each([
    "",
    "justone",
    "https://gitlab.com/a/b",
    "https://github.com.evil.com/a/b",
    "https://evil.com/github.com/a/b",
    "https://user:pass@github.com/a/b",
    "https://github.com:8443/a/b",
    "javascript:alert(1)//github.com/a/b",
    "file:///etc/passwd",
    "-bad/repo",
    "bad-/repo",
    "a--b/repo",
    "owner/..",
    "owner/re po",
    "../../etc/passwd",
    "a/b/c",
  ])("rejects %s", (input) => {
    expect(parseRepoInput(input)).toBeNull();
  });
});

describe("safeReturnTo", () => {
  it("keeps same-origin paths", () => {
    expect(safeReturnTo("/r/a/b/story?x=1")).toBe("/r/a/b/story?x=1");
  });
  it.each(["https://evil.com", "//evil.com/x", "/\\evil.com", "javascript:alert(1)", "", null, "r/a"])("rejects %s", (v) => {
    expect(safeReturnTo(v as string)).toBe("/");
  });
});
