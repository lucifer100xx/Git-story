import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Commit, RepoMeta } from "@/lib/types";

// Stub the HTTP layer: each test sets how GitHub "answers" per operation.
type Handler = (params: Record<string, unknown>) => unknown;
let handlers: Record<string, Handler> = {};

vi.mock("./api", async (orig) => {
  const actual = await orig<typeof import("./api")>();
  return {
    ...actual,
    apiGet: vi.fn(async (op: string, params: Record<string, unknown>) => {
      const h = handlers[op];
      if (!h) throw new actual.ApiError("not_found", `no stub for ${op}`, 404);
      const data = h(params);
      return { data, meta: { rateLimit: null, cached: false, scope: "public" } };
    }),
  };
});

const { analyzeRepository } = await import("./run");
const { ApiError } = await import("./api");

const meta = (defaultBranch: string): RepoMeta => ({
  owner: "o", name: "r", fullName: "o/r", description: null, htmlUrl: "https://github.com/o/r", homepage: null,
  stars: 0, forks: 0, watchers: 0, openIssues: 0, defaultBranch, createdAt: "2026-01-01T00:00:00Z", updatedAt: "2026-01-02T00:00:00Z",
  pushedAt: null, private: false, archived: false, fork: false, license: null, topics: [], sizeKb: 1, ownerAvatar: null,
});

const commit = (sha: string, parents: string[], day: number): Commit => ({
  sha, parents, message: `feat: change ${sha}`, authorName: "Ada", authorLogin: "ada", authorAvatar: null,
  date: new Date(Date.UTC(2026, 0, day)).toISOString(), committerDate: new Date(Date.UTC(2026, 0, day)).toISOString(), htmlUrl: "",
});

const SHA = (n: number) => String(n).repeat(40).slice(0, 40);
const history = [commit(SHA(3), [SHA(2)], 3), commit(SHA(2), [SHA(1)], 2), commit(SHA(1), [], 1)];
const opts = { maxCommits: 100, fileDetailCount: 0, branchLimit: 0, tryGraphQL: false };

function stubRepo(defaultBranch: string, branches: { name: string; sha: string }[]) {
  const exists = (ref: unknown) => branches.some((b) => b.name === ref);
  handlers = {
    repo: () => meta(defaultBranch),
    languages: () => ({ TypeScript: 100 }),
    contributors: () => [],
    branches: () => branches.map((b) => ({ ...b, protected: false })),
    tags: () => [],
    releases: () => [],
    "commit-count": (p) => {
      if (!exists(p.sha)) throw new ApiError("not_found", "No commit found", 404);
      return { count: history.length };
    },
    tree: (p) => {
      if (!exists(p.sha)) throw new ApiError("not_found", "No tree", 404);
      return { entries: [], truncated: false };
    },
    commits: (p) => {
      if (!exists(p.sha)) throw new ApiError("not_found", "No commit found", 404);
      return history;
    },
  };
}

describe("analyzeRepository", () => {
  beforeEach(() => {
    handlers = {};
  });

  it("analyzes the default branch when it exists", async () => {
    stubRepo("main", [{ name: "main", sha: SHA(3) }]);
    const a = await analyzeRepository("o", "r", opts, new AbortController().signal, () => undefined);
    expect(a.repo.defaultBranch).toBe("main");
    expect(a.commits).toHaveLength(3);
    expect(a.coverage.complete).toBe(true);
    expect(a.coverage.notes.join(" ")).not.toMatch(/default branch/);
  });

  it("falls back to an existing branch when the default branch is missing, and says so", async () => {
    stubRepo("main", [{ name: "feature/x", sha: SHA(3) }]);
    const a = await analyzeRepository("o", "r", opts, new AbortController().signal, () => undefined);
    expect(a.repo.defaultBranch).toBe("feature/x");
    expect(a.commits).toHaveLength(3);
    expect(a.coverage.totalCommits).toBe(3);
    expect(a.coverage.notes[0]).toMatch(/"main" as the default branch, but no such branch exists.*"feature\/x"/);
    // The failed first attempts at count and tree must not linger as notes.
    expect(a.coverage.notes.some((n) => /^(Commit count|File tree)/.test(n))).toBe(false);
  });

  it("prefers a conventional branch name when falling back", async () => {
    stubRepo("trunk-old", [{ name: "a-branch", sha: SHA(3) }, { name: "master", sha: SHA(3) }]);
    const a = await analyzeRepository("o", "r", opts, new AbortController().signal, () => undefined);
    expect(a.repo.defaultBranch).toBe("master");
  });

  it("stops when cancelled", async () => {
    stubRepo("main", [{ name: "main", sha: SHA(3) }]);
    const ac = new AbortController();
    ac.abort();
    handlers.repo = () => {
      throw new ApiError("aborted", "Cancelled", 499);
    };
    await expect(analyzeRepository("o", "r", opts, ac.signal, () => undefined)).rejects.toMatchObject({ code: "aborted" });
  });
});
