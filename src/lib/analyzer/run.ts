"use client";

import {
  ANALYSIS_VERSION,
  type Analysis,
  type Branch,
  type Commit,
  type Contributor,
  type Coverage,
  type RateLimitInfo,
  type Release,
  type RepoMeta,
  type RepoTree,
  type Scope,
  type Tag,
} from "@/lib/types";
import { ApiError, apiGet, mapLimit } from "./api";

export interface AnalyzeOptions {
  maxCommits: number;
  fileDetailCount: number;
  branchLimit: number;
  /** Whether line statistics via GraphQL should be attempted (needs a token on the server). */
  tryGraphQL: boolean;
}

export interface Progress {
  phase: string;
  detail?: string;
  /** 0..1 */
  value: number;
}

type ProgressFn = (p: Progress) => void;

const MAX_LIST_PAGES = { contributors: 5, branches: 5, tags: 5, releases: 5 } as const;

async function listAll<T>(op: string, base: Record<string, string>, maxPages: number, signal: AbortSignal, track: (rl: RateLimitInfo | null) => void) {
  const items: T[] = [];
  let complete = true;
  for (let page = 1; page <= maxPages; page++) {
    const res = await apiGet<T[]>(op, { ...base, page }, signal);
    track(res.meta.rateLimit);
    items.push(...res.data);
    if (!res.meta.link?.next) break;
    if (page === maxPages) complete = false;
  }
  return { items, complete };
}

/** Commits reachable from `head` through parent links, within the given map. */
export function reachable(head: string, bySha: Map<string, Commit>): Set<string> {
  const seen = new Set<string>();
  const stack = [head];
  while (stack.length) {
    const sha = stack.pop()!;
    if (seen.has(sha)) continue;
    const c = bySha.get(sha);
    if (!c) continue;
    seen.add(sha);
    for (const p of c.parents) if (!seen.has(p)) stack.push(p);
  }
  return seen;
}

export async function analyzeRepository(owner: string, repo: string, opts: AnalyzeOptions, signal: AbortSignal, onProgress: ProgressFn): Promise<Analysis> {
  const started = performance.now();
  const base = { owner, repo };
  const notes: string[] = [];
  let rateLimit: RateLimitInfo | null = null;
  let scope: Scope = "public";
  const track = (rl: RateLimitInfo | null) => {
    if (rl) rateLimit = rl;
  };

  onProgress({ phase: "Reading repository", value: 0.02 });
  const repoRes = await apiGet<RepoMeta>("repo", base, signal);
  track(repoRes.meta.rateLimit);
  const meta = repoRes.data;
  scope = meta.private ? "private" : "public";
  const canonical = { owner: meta.owner || owner, repo: meta.name || repo };

  onProgress({ phase: "Collecting metadata", detail: "Languages, contributors, branches, releases", value: 0.08 });
  const soft = async <T>(label: string, fn: () => Promise<T>, fallback: T): Promise<T> => {
    try {
      return await fn();
    } catch (err) {
      if (err instanceof ApiError && err.code === "aborted") throw err;
      if (err instanceof ApiError && err.code === "rate_limited") throw err;
      notes.push(`${label} could not be loaded${err instanceof Error ? `: ${err.message}` : ""}.`);
      return fallback;
    }
  };

  const loadCount = () =>
    soft("Commit count", async () => {
      const r = await apiGet<{ count: number }>("commit-count", { ...canonical, sha: meta.defaultBranch }, signal);
      track(r.meta.rateLimit);
      return r.data.count;
    }, null as number | null);
  const loadTree = () =>
    soft("File tree", async () => {
      const r = await apiGet<RepoTree>("tree", { ...canonical, sha: meta.defaultBranch }, signal);
      track(r.meta.rateLimit);
      return r.data;
    }, null as RepoTree | null);

  // eslint-disable-next-line prefer-const -- countRes and tree are re-fetched if the default branch is missing
  let [languages, contributorsRes, branchesRes, tagsRes, releasesRes, countRes, tree] = await Promise.all([
    soft("Languages", async () => {
      const r = await apiGet<Record<string, number>>("languages", canonical, signal);
      track(r.meta.rateLimit);
      return r.data;
    }, {} as Record<string, number>),
    soft("Contributors", () => listAll<Contributor>("contributors", canonical, MAX_LIST_PAGES.contributors, signal, track), { items: [] as Contributor[], complete: false }),
    soft("Branches", () => listAll<Branch>("branches", canonical, MAX_LIST_PAGES.branches, signal, track), { items: [] as Branch[], complete: false }),
    soft("Tags", () => listAll<Tag>("tags", canonical, MAX_LIST_PAGES.tags, signal, track), { items: [] as Tag[], complete: false }),
    soft("Releases", () => listAll<Release>("releases", canonical, MAX_LIST_PAGES.releases, signal, track), { items: [] as Release[], complete: false }),
    loadCount(),
    loadTree(),
  ]);

  // GitHub can report a default branch that no longer exists (for example, a new
  // repository whose only branch is a feature branch). Analyze an existing branch
  // instead of calling the repository empty, and say so.
  const branchNames = new Set(branchesRes.items.map((b) => b.name));
  if (branchesRes.complete && branchesRes.items.length > 0 && !branchNames.has(meta.defaultBranch)) {
    const missing = meta.defaultBranch;
    const pick = ["main", "master", "trunk", "develop"].find((n) => branchNames.has(n)) ?? [...branchesRes.items].sort((x, y) => x.name.localeCompare(y.name))[0].name;
    for (let i = notes.length - 1; i >= 0; i--) if (/^(Commit count|File tree) /.test(notes[i])) notes.splice(i, 1);
    meta.defaultBranch = pick;
    [countRes, tree] = await Promise.all([loadCount(), loadTree()]);
    notes.unshift(`GitHub lists "${missing}" as the default branch, but no such branch exists. GitStory analyzed "${pick}" instead.`);
  }

  // Default branch history
  const bySha = new Map<string, Commit>();
  const order: string[] = [];
  const add = (c: Commit) => {
    if (!bySha.has(c.sha)) {
      bySha.set(c.sha, c);
      order.push(c.sha);
    }
  };
  let empty = false;
  let historyComplete = false;
  const maxPages = Math.ceil(opts.maxCommits / 100);
  const expectedPages = countRes ? Math.min(maxPages, Math.ceil(countRes / 100)) : maxPages;
  for (let page = 1; page <= maxPages; page++) {
    onProgress({ phase: "Reading commit history", detail: `Page ${page}${expectedPages ? ` of ~${expectedPages}` : ""}`, value: 0.15 + 0.5 * Math.min(1, page / Math.max(1, expectedPages)) });
    try {
      const r = await apiGet<Commit[]>("commits", { ...canonical, sha: meta.defaultBranch, page }, signal);
      track(r.meta.rateLimit);
      r.data.forEach(add);
      if (!r.meta.link?.next) {
        historyComplete = true;
        break;
      }
    } catch (err) {
      if (err instanceof ApiError && (err.code === "empty_repository" || (err.code === "not_found" && page === 1))) {
        empty = true;
        historyComplete = true;
        break;
      }
      if (err instanceof ApiError && err.code === "rate_limited" && order.length > 0) {
        notes.push("GitHub's rate limit was reached while reading history; results are partial.");
        break;
      }
      throw err;
    }
  }
  const defaultCount = order.length;

  // Line statistics (GraphQL, only when the server has a token)
  let statsSource: Coverage["statsSource"] = "none";
  if (opts.tryGraphQL && defaultCount > 0) {
    let after: string | null = null;
    let got = 0;
    try {
      for (let i = 0; i < Math.ceil(defaultCount / 100); i++) {
        onProgress({ phase: "Reading line statistics", detail: `${got} of ${defaultCount} commits`, value: 0.66 + 0.08 * (got / defaultCount) });
        const r: Awaited<ReturnType<typeof apiGet<{ hasNextPage: boolean; endCursor: string | null; nodes: { sha: string; additions: number; deletions: number; changedFiles: number | null }[] }>>> =
          await apiGet("history", { ...canonical, ref: meta.defaultBranch, after }, signal);
        for (const n of r.data.nodes) {
          const c = bySha.get(n.sha);
          if (c) {
            c.additions = n.additions;
            c.deletions = n.deletions;
            if (n.changedFiles !== null) c.changedFiles = n.changedFiles;
          }
        }
        got += r.data.nodes.length;
        if (!r.data.hasNextPage || !r.data.endCursor) break;
        after = r.data.endCursor;
      }
      statsSource = "graphql";
    } catch (err) {
      if (err instanceof ApiError && err.code === "aborted") throw err;
      if (!(err instanceof ApiError && err.code === "auth_required")) notes.push("Line statistics could not be loaded for all commits.");
    }
  }

  // Extra branches: load the recent history of branches whose head is not on the default branch.
  const branches = branchesRes.items;
  const branchesLoaded: string[] = [];
  if (opts.branchLimit > 0 && branches.length > 1) {
    const candidates = branches.filter((b) => b.name !== meta.defaultBranch && !bySha.has(b.sha)).slice(0, opts.branchLimit);
    await mapLimit(
      candidates,
      3,
      async (b, i) => {
        onProgress({ phase: "Loading branches", detail: b.name, value: 0.75 + 0.08 * (i / candidates.length) });
        try {
          const r = await apiGet<Commit[]>("commits", { ...canonical, sha: b.name, page: 1 }, signal);
          track(r.meta.rateLimit);
          r.data.forEach(add);
          branchesLoaded.push(b.name);
        } catch (err) {
          if (err instanceof ApiError && err.code === "aborted") throw err;
          notes.push(`Branch ${b.name} could not be loaded.`);
        }
      },
      signal,
    );
  }

  // Per-file details for the most recent commits on the default branch.
  let fileDetailCommits = 0;
  if (opts.fileDetailCount > 0 && defaultCount > 0) {
    const targets = order.slice(0, defaultCount).map((s) => bySha.get(s)!).filter((c) => c.parents.length <= 1).slice(0, opts.fileDetailCount);
    let done = 0;
    await mapLimit(
      targets,
      4,
      async (c) => {
        try {
          const r = await apiGet<Commit>("commit", { ...canonical, sha: c.sha }, signal);
          track(r.meta.rateLimit);
          c.files = r.data.files;
          c.filesTruncated = r.data.filesTruncated;
          c.changedFiles = r.data.changedFiles ?? c.changedFiles;
          if (c.additions === undefined && r.data.additions !== undefined) {
            c.additions = r.data.additions;
            c.deletions = r.data.deletions;
          }
          fileDetailCommits++;
        } catch (err) {
          if (err instanceof ApiError && (err.code === "aborted" || err.code === "rate_limited")) {
            if (err.code === "rate_limited") notes.push("Rate limit reached while loading file details.");
            throw err;
          }
        } finally {
          done++;
          onProgress({ phase: "Reading changed files", detail: `${done} of ${targets.length} commits`, value: 0.84 + 0.15 * (done / targets.length) });
        }
      },
      signal,
    ).catch((err) => {
      if (err instanceof ApiError && err.code === "rate_limited") return [];
      throw err;
    });
    if (statsSource === "none" && fileDetailCommits > 0) statsSource = "details";
  }

  const commits = order.map((s) => bySha.get(s)!);
  const totalCommits = countRes ?? (historyComplete ? defaultCount : null);
  const complete = historyComplete || (totalCommits !== null && defaultCount >= totalCommits);
  if (!complete) {
    notes.unshift(
      totalCommits
        ? `Analyzed the ${defaultCount.toLocaleString()} most recent of ${totalCommits.toLocaleString()} commits on ${meta.defaultBranch}.`
        : `Analyzed the ${defaultCount.toLocaleString()} most recent commits on ${meta.defaultBranch}; older history was not fetched.`,
    );
  }
  if (!contributorsRes.complete) notes.push("Contributor list is partial (GitHub lists at most 500 contributors with details).");
  if (tree?.truncated) notes.push("The file tree is very large and GitHub truncated it.");
  if (empty) notes.push("This repository has no commits yet.");

  onProgress({ phase: "Building the story", value: 1 });
  return {
    version: ANALYSIS_VERSION,
    id: `${scope}:${canonical.owner.toLowerCase()}/${canonical.repo.toLowerCase()}`,
    scope,
    fetchedAt: new Date().toISOString(),
    durationMs: Math.round(performance.now() - started),
    repo: meta,
    languages,
    contributors: contributorsRes.items,
    branches,
    tags: tagsRes.items,
    releases: releasesRes.items.filter((r) => !r.draft),
    commits,
    tree,
    coverage: {
      commitsFetched: defaultCount,
      totalCommits,
      complete,
      commitLimit: opts.maxCommits,
      branchesLoaded,
      branchesTotal: branches.length,
      branchesComplete: branchesRes.complete,
      fileDetailCommits,
      statsSource,
      contributorsComplete: contributorsRes.complete,
      releasesComplete: releasesRes.complete,
      tagsComplete: tagsRes.complete,
      treeAvailable: Boolean(tree),
      treeTruncated: Boolean(tree?.truncated),
      notes,
    },
    rateLimit,
  };
}

/** Load the most recent page of a branch's history into an existing analysis. */
export async function loadBranchInto(analysis: Analysis, branch: string, signal: AbortSignal): Promise<Analysis> {
  const r = await apiGet<Commit[]>("commits", { owner: analysis.repo.owner, repo: analysis.repo.name, sha: branch, page: 1 }, signal);
  const known = new Set(analysis.commits.map((c) => c.sha));
  const added = r.data.filter((c) => !known.has(c.sha));
  return {
    ...analysis,
    commits: [...analysis.commits, ...added],
    coverage: { ...analysis.coverage, branchesLoaded: Array.from(new Set([...analysis.coverage.branchesLoaded, branch])) },
    rateLimit: r.meta.rateLimit ?? analysis.rateLimit,
  };
}

/** Fetch older default-branch history (next pages) and merge it into the analysis. */
export async function loadMoreHistory(analysis: Analysis, pages: number, signal: AbortSignal): Promise<Analysis> {
  const owner = analysis.repo.owner;
  const repo = analysis.repo.name;
  const mainCount = analysis.coverage.commitsFetched;
  const main = analysis.commits.slice(0, mainCount);
  let extra = analysis.commits.slice(mainCount);
  const known = new Set(main.map((c) => c.sha));
  const added: Commit[] = [];
  let complete = false;
  let rateLimit = analysis.rateLimit;
  const startPage = Math.floor(mainCount / 100) + 1;
  for (let page = startPage; page < startPage + pages; page++) {
    const r = await apiGet<Commit[]>("commits", { owner, repo, sha: analysis.repo.defaultBranch, page }, signal);
    rateLimit = r.meta.rateLimit ?? rateLimit;
    for (const c of r.data) if (!known.has(c.sha)) {
      known.add(c.sha);
      added.push(c);
    }
    if (!r.meta.link?.next) {
      complete = true;
      break;
    }
  }
  extra = extra.filter((c) => !known.has(c.sha));
  const fetched = mainCount + added.length;
  const total = analysis.coverage.totalCommits;
  const isComplete = complete || (total !== null && fetched >= total);
  const notes = analysis.coverage.notes.filter((n) => !/^Analyzed the /.test(n));
  if (!isComplete) {
    notes.unshift(total ? `Analyzed the ${fetched.toLocaleString()} most recent of ${total.toLocaleString()} commits on ${analysis.repo.defaultBranch}.` : `Analyzed the ${fetched.toLocaleString()} most recent commits on ${analysis.repo.defaultBranch}; older history was not fetched.`);
  }
  return {
    ...analysis,
    commits: [...main, ...added, ...extra],
    coverage: { ...analysis.coverage, commitsFetched: fetched, complete: isComplete, commitLimit: Math.max(analysis.coverage.commitLimit, fetched), notes },
    rateLimit,
  };
}
