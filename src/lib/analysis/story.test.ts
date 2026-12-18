import { describe, expect, it } from "vitest";
import { buildDemoAnalysis } from "@/lib/demo/demo-data";
import type { Analysis, Commit } from "@/lib/types";
import { derive } from "./derive";
import { compareRepos } from "./compare";
import { fileStats } from "./files";
import { healthChecks } from "./health";
import { releaseJourney } from "./releases";
import { buildStory } from "./story";

const NOW = Date.parse("2026-12-01T00:00:00Z");

function fakeAnalysis(commits: Commit[], extra: Partial<Analysis> = {}): Analysis {
  const demo = buildDemoAnalysis(NOW);
  return {
    ...demo,
    scope: "public",
    commits,
    tags: [],
    releases: [],
    branches: [],
    tree: null,
    coverage: { ...demo.coverage, commitsFetched: commits.length, totalCommits: commits.length, complete: true },
    ...extra,
  };
}

function commit(sha: string, parent: string | null, date: string, message: string, author = "Ada"): Commit {
  return { sha, parents: parent ? [parent] : [], message, authorName: author, authorLogin: null, authorAvatar: null, date, committerDate: date, htmlUrl: "" };
}

describe("story engine", () => {
  it("is deterministic for the demo dataset", () => {
    const a = buildDemoAnalysis(NOW);
    const s1 = buildStory(a, NOW);
    const s2 = buildStory(buildDemoAnalysis(NOW), NOW);
    expect(s1.chapters.map((c) => c.title)).toEqual(s2.chapters.map((c) => c.title));
    expect(s1.chapters.length).toBeGreaterThanOrEqual(4);
    expect(s1.chapters.length).toBeLessThanOrEqual(14);
    expect(s1.chapters[0].theme).toBe("origin");
  });

  it("covers every commit exactly once across chapters", () => {
    const a = buildDemoAnalysis(NOW);
    const s = buildStory(a, NOW);
    const total = s.chapters.reduce((n, c) => n + c.commitCount, 0);
    expect(total).toBe(derive(a).main.length);
  });

  it("detects the inactive period in the demo", () => {
    const s = buildStory(buildDemoAnalysis(NOW), NOW);
    expect(s.interludes.length).toBeGreaterThanOrEqual(1);
    expect(s.interludes.some((i) => i.days >= 60)).toBe(true);
    expect(s.milestones.some((m) => m.kind === "inactive")).toBe(true);
  });

  it("labels releases and inferred milestones", () => {
    const s = buildStory(buildDemoAnalysis(NOW), NOW);
    expect(s.milestones.filter((m) => m.kind === "release" || m.kind === "major-release").length).toBeGreaterThan(0);
    for (const m of s.milestones) if (m.kind === "refactor" || m.kind === "stabilization") expect(m.inferred).toBe(true);
    expect(s.milestones.find((m) => m.kind === "origin")!.inferred).toBe(false);
  });

  it("calls the first commit 'earliest analyzed' when history is partial", () => {
    const commits = [commit("c", "b", "2024-03-01T00:00:00Z", "fix bug"), commit("b", "a", "2024-02-01T00:00:00Z", "add feature"), commit("a", null, "2024-01-01T00:00:00Z", "Initial commit")];
    const a = fakeAnalysis(commits, { coverage: { ...fakeAnalysis(commits).coverage, complete: false, totalCommits: 50 } });
    const s = buildStory(a, NOW);
    expect(s.partial).toBe(true);
    expect(s.milestones[0].title).toBe("Earliest analyzed commit");
  });

  it("handles empty repositories", () => {
    const s = buildStory(fakeAnalysis([]), NOW);
    expect(s.chapters).toEqual([]);
    expect(s.intro).toMatch(/no analyzable commits/);
  });

  it("splits at long inactivity gaps", () => {
    const commits = [
      commit("d", "c", "2024-09-01T00:00:00Z", "add export"),
      commit("c", "b", "2024-08-30T00:00:00Z", "add import"),
      commit("b", "a", "2024-01-02T00:00:00Z", "add parser"),
      commit("a", null, "2024-01-01T00:00:00Z", "Initial commit"),
    ];
    const s = buildStory(fakeAnalysis(commits), NOW);
    expect(s.interludes).toHaveLength(1);
    expect(s.interludes[0].days).toBeGreaterThan(200);
  });
});

describe("health, files, releases, compare", () => {
  const a = buildDemoAnalysis(NOW);
  it("produces every health check with explanations", () => {
    const checks = healthChecks(a, NOW);
    expect(checks.map((c) => c.id)).toEqual(["activity", "consistency", "concentration", "releases", "docs", "tests", "ci"]);
    for (const c of checks) {
      expect(c.explanation.length).toBeGreaterThan(10);
      expect(c.limitation.length).toBeGreaterThan(10);
    }
    expect(checks.find((c) => c.id === "ci")!.status).toBe("good");
    expect(checks.find((c) => c.id === "tests")!.status).toBe("good");
  });
  it("reports unknown when the tree is missing", () => {
    const checks = healthChecks({ ...a, tree: null }, NOW);
    expect(checks.find((c) => c.id === "docs")!.status).toBe("unknown");
  });
  it("aggregates file statistics", () => {
    const fs = fileStats(a);
    expect(fs.files.length).toBeGreaterThan(5);
    expect(fs.files[0].commits).toBeGreaterThanOrEqual(fs.files[1].commits);
    expect(fs.sampleSize).toBeGreaterThan(0);
  });
  it("counts commits between releases using the DAG", () => {
    const j = releaseJourney(a);
    expect(j.length).toBe(6);
    expect(j[0].daysSincePrevious).toBeNull();
    for (const it of j) expect(it.commitsSincePrevious).toBeGreaterThan(0);
    const total = j.reduce((n, it) => n + (it.commitsSincePrevious ?? 0), 0);
    expect(total).toBeLessThanOrEqual(derive(a).main.length);
  });
  it("compares on a matching window", () => {
    const cmp = compareRepos(a, a, "last12", NOW);
    expect(cmp.a.commits).toBe(cmp.b.commits);
    expect(cmp.series.length).toBeGreaterThanOrEqual(12);
  });
});
