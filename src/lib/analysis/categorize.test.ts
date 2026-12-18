import { describe, expect, it } from "vitest";
import { classifyCommit } from "./categorize";

const c = (message: string, parents = 1, files?: string[]) => ({
  message,
  parents: Array.from({ length: parents }, (_, i) => `p${i}`),
  files: files?.map((filename) => ({ filename, status: "modified", additions: 1, deletions: 0 })),
});

describe("classifyCommit", () => {
  it("uses the graph for merges", () => {
    expect(classifyCommit(c("Anything", 2))).toMatchObject({ category: "merge", source: "structure" });
    expect(classifyCommit(c("Merge pull request #4 from a/b"))).toMatchObject({ category: "merge" });
  });
  it("reads conventional commits", () => {
    expect(classifyCommit(c("feat(api): add pagination"))).toMatchObject({ category: "feature", source: "conventional", scope: "api", breaking: false });
    expect(classifyCommit(c("fix!: drop node 16"))).toMatchObject({ category: "fix", breaking: true });
    expect(classifyCommit(c("chore(deps): bump x from 1 to 2"))).toMatchObject({ category: "deps" });
  });
  it("falls back to keywords and labels them", () => {
    expect(classifyCommit(c("Fix crash on startup"))).toMatchObject({ category: "fix", source: "keyword" });
    expect(classifyCommit(c("Add dark mode"))).toMatchObject({ category: "feature", source: "keyword" });
    expect(classifyCommit(c("Refactor parser into modules"))).toMatchObject({ category: "refactor" });
    expect(classifyCommit(c("Bump lodash from 4.17.20 to 4.17.21"))).toMatchObject({ category: "deps" });
    expect(classifyCommit(c("Revert \"Add thing\""))).toMatchObject({ category: "revert" });
  });
  it("uses file paths when every file agrees", () => {
    expect(classifyCommit(c("Tweak", 1, ["docs/a.md", "README.md"]))).toMatchObject({ category: "docs", source: "files" });
    expect(classifyCommit(c("Tweak", 1, [".github/workflows/ci.yml"]))).toMatchObject({ category: "ci", source: "files" });
  });
  it("returns other when nothing matches", () => {
    expect(classifyCommit(c("wibble"))).toMatchObject({ category: "other", source: "none" });
  });
});
