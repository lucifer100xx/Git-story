import type { Analysis } from "@/lib/types";
import { DAY, type Derived, derive, median, monthKey, monthRange, tagDates } from "./derive";

/**
 * Transparent, rule-based project signals. These describe observable
 * repository activity and configuration. They do not measure code quality,
 * security, or reliability, and every check says so.
 */

export type HealthStatus = "good" | "fair" | "attention" | "unknown" | "info";

export interface HealthCheck {
  id: string;
  label: string;
  status: HealthStatus;
  value: string;
  explanation: string;
  rule: string;
  limitation: string;
  evidence: string[];
}

const DOC_PATTERNS: [RegExp, string][] = [
  [/^readme(\.[a-z]+)?$/i, "README"],
  [/^(\.github\/|docs\/)?contributing(\.[a-z]+)?$/i, "CONTRIBUTING"],
  [/^licen[sc]e(\.[a-z]+)?$|^copying$/i, "LICENSE"],
  [/^(changelog|changes|history)(\.[a-z]+)?$/i, "CHANGELOG"],
  [/^(\.github\/)?code_of_conduct(\.[a-z]+)?$/i, "CODE_OF_CONDUCT"],
  [/^(\.github\/)?security(\.[a-z]+)?$/i, "SECURITY"],
  [/^docs?\//i, "docs/ folder"],
];

const TEST_PATTERNS: [RegExp, string][] = [
  [/(^|\/)(vitest|jest|karma|ava|playwright|cypress)\.config\.[a-z]+$/i, "JS test runner config"],
  [/(^|\/)(pytest\.ini|tox\.ini|conftest\.py)$/i, "Python test config"],
  [/(^|\/)phpunit\.xml(\.dist)?$/i, "PHPUnit config"],
  [/(^|\/)\.rspec$/i, "RSpec config"],
  [/(^|\/)(__tests__|tests?|spec|specs|e2e)\//i, "test directory"],
  [/\.(test|spec)\.[a-z0-9]+$/i, "test files"],
  [/_test\.(go|py|rb|exs?)$/i, "test files"],
  [/(^|\/)test_[^/]+\.py$/i, "test files"],
  [/(^|\/)src\/test\//i, "test sources"],
];

const CI_PATTERNS: [RegExp, string][] = [
  [/^\.github\/workflows\/[^/]+\.ya?ml$/i, "GitHub Actions"],
  [/^\.gitlab-ci\.yml$/i, "GitLab CI"],
  [/^\.circleci\/config\.yml$/i, "CircleCI"],
  [/^\.travis\.yml$/i, "Travis CI"],
  [/^azure-pipelines\.ya?ml$/i, "Azure Pipelines"],
  [/^Jenkinsfile$/i, "Jenkins"],
  [/^\.buildkite\//i, "Buildkite"],
  [/^\.drone\.ya?ml$/i, "Drone"],
  [/^bitbucket-pipelines\.yml$/i, "Bitbucket Pipelines"],
];

function detect(paths: string[], patterns: [RegExp, string][]): string[] {
  const found = new Set<string>();
  for (const p of paths) for (const [re, label] of patterns) if (re.test(p)) found.add(label);
  return [...found];
}

function ago(ms: number): string {
  const days = Math.floor(ms / DAY);
  if (days < 1) return "today";
  if (days < 60) return `${days} day${days === 1 ? "" : "s"} ago`;
  if (days < 730) return `${Math.round(days / 30.4)} months ago`;
  return `${(days / 365.25).toFixed(1)} years ago`;
}

export function healthChecks(analysis: Analysis, now = Date.now(), dIn?: Derived): HealthCheck[] {
  const d = dIn ?? derive(analysis);
  const checks: HealthCheck[] = [];
  const paths = analysis.tree?.entries.map((e) => e.path) ?? [];
  const treeKnown = Boolean(analysis.tree);

  // Recent activity
  const last = d.last?.time ?? (analysis.repo.pushedAt ? Date.parse(analysis.repo.pushedAt) : null);
  if (last === null) {
    checks.push({ id: "activity", label: "Recent activity", status: "unknown", value: "No commits", explanation: "No commits were found on the default branch.", rule: "Good within 30 days, fair within 180 days, attention beyond that.", limitation: "Work may happen on other branches or forks.", evidence: [] });
  } else {
    const age = now - last;
    checks.push({
      id: "activity",
      label: "Recent activity",
      status: analysis.repo.archived ? "info" : age <= 30 * DAY ? "good" : age <= 180 * DAY ? "fair" : "attention",
      value: analysis.repo.archived ? "Archived" : `Last commit ${ago(age)}`,
      explanation: analysis.repo.archived ? "The owner archived this repository, so no new activity is expected." : "How recently the default branch received a commit.",
      rule: "Good within 30 days, fair within 180 days, attention beyond that.",
      limitation: "Finished or stable projects can be inactive and still be perfectly usable. Activity on other branches is not counted.",
      evidence: d.last ? [`${d.last.sha.slice(0, 7)} ${d.last.subject}`] : [],
    });
  }

  // Maintenance consistency: share of the last 12 months with at least one commit.
  const windowStart = now - 365 * DAY;
  // Exactly the 12 most recent calendar months, the current (partial) one included.
  const last12 = new Set(monthRange(now - 400 * DAY, now).slice(-12));
  const months = new Set(d.main.map((c) => monthKey(c.time)).filter((k) => last12.has(k)));
  const historyCovers = d.first ? d.first.time <= windowStart || analysis.coverage.complete : false;
  const activeMonths = months.size;
  checks.push({
    id: "consistency",
    label: "Maintenance consistency",
    status: !d.first ? "unknown" : activeMonths >= 9 ? "good" : activeMonths >= 4 ? "fair" : "attention",
    value: `${activeMonths} of the last 12 months had commits`,
    explanation: "Steady activity spread over the year, rather than a single burst.",
    rule: "Good for 9+ active months, fair for 4-8, attention below 4.",
    limitation: historyCovers ? "Counts default-branch commits only." : "The analyzed history does not reach back a full year, so this may undercount.",
    evidence: [...months].sort().slice(-12),
  });

  // Contributor concentration
  const recent = d.main.filter((c) => c.time >= windowStart);
  const pool = recent.length >= 20 ? recent : d.main;
  const counts = new Map<string, number>();
  for (const c of pool) counts.set(c.authorDisplay, (counts.get(c.authorDisplay) ?? 0) + 1);
  const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  const topShare = pool.length ? sorted[0][1] / pool.length : 0;
  let needed = 0;
  let acc = 0;
  for (const [, n] of sorted) {
    acc += n;
    needed++;
    if (acc >= pool.length * 0.5) break;
  }
  checks.push({
    id: "concentration",
    label: "Contributor concentration",
    status: pool.length === 0 ? "unknown" : sorted.length === 1 ? "info" : topShare > 0.8 ? "attention" : topShare > 0.5 ? "fair" : "good",
    value: pool.length ? `Top author made ${Math.round(topShare * 100)}% of commits; ${needed} author${needed === 1 ? "" : "s"} account for half` : "No data",
    explanation: "How dependent recent work is on a few people. High concentration means knowledge may sit with one maintainer.",
    rule: "Good below 50% for the top author, fair up to 80%, attention above. Single-author projects are shown as information.",
    limitation: "Commit counts say nothing about the size or value of contributions, and squash-merging hides co-authors. Uses the last 12 months when there are 20+ commits, otherwise all analyzed commits.",
    evidence: sorted.slice(0, 3).map(([n, c]) => `${n}: ${c}`),
  });

  // Release activity
  const tags = tagDates(analysis, d);
  const releases = tags.filter((t) => t.release);
  const series = releases.length ? releases : tags;
  const lastYear = series.filter((t) => t.time >= windowStart);
  const intervals = series.slice(1).map((t, i) => (t.time - series[i].time) / DAY);
  checks.push({
    id: "releases",
    label: "Release activity",
    status: series.length === 0 ? "info" : lastYear.length >= 2 ? "good" : lastYear.length === 1 ? "fair" : "attention",
    value: series.length === 0 ? "No releases or tags" : `${lastYear.length} in the last 12 months${intervals.length ? `, median ${Math.round(median(intervals))} days apart` : ""}`,
    explanation: releases.length ? "Published GitHub releases." : series.length ? "No GitHub releases; using git tags instead." : "Many projects ship without tags (apps, websites, monorepos with other tooling).",
    rule: "Good for 2+ releases in the last 12 months, fair for 1, attention for none when the project has released before.",
    limitation: "Projects may publish through package registries without GitHub releases.",
    evidence: series.slice(-3).map((t) => t.name),
  });

  // Documentation
  const docs = detect(paths, DOC_PATTERNS);
  if (analysis.repo.license && !docs.includes("LICENSE")) docs.push("LICENSE");
  checks.push({
    id: "docs",
    label: "Documentation presence",
    status: !treeKnown ? "unknown" : docs.includes("README") && docs.length >= 3 ? "good" : docs.includes("README") ? "fair" : "attention",
    value: treeKnown ? (docs.length ? docs.join(", ") : "None found") : "File tree unavailable",
    explanation: "Whether common documentation files exist on the default branch.",
    rule: "Good with a README plus two of CONTRIBUTING, LICENSE, CHANGELOG, CODE_OF_CONDUCT, SECURITY or docs/. Fair with a README alone.",
    limitation: "Presence only. GitStory does not read or judge the content of these files.",
    evidence: docs,
  });

  // Testing configuration
  const tests = detect(paths, TEST_PATTERNS);
  checks.push({
    id: "tests",
    label: "Testing configuration",
    status: !treeKnown ? "unknown" : tests.length ? "good" : "attention",
    value: treeKnown ? (tests.length ? tests.join(", ") : "No test files or config detected") : "File tree unavailable",
    explanation: "Whether the repository contains recognizable test files or test runner configuration.",
    rule: "Good when any known test pattern is found.",
    limitation: "Does not run the tests or measure coverage. Unusual layouts may not be detected.",
    evidence: tests,
  });

  // CI/CD configuration
  const ci = detect(paths, CI_PATTERNS);
  checks.push({
    id: "ci",
    label: "CI/CD configuration",
    status: !treeKnown ? "unknown" : ci.length ? "good" : "attention",
    value: treeKnown ? (ci.length ? ci.join(", ") : "No CI configuration detected") : "File tree unavailable",
    explanation: "Whether a continuous integration or delivery service is configured in the repository.",
    rule: "Good when a known CI configuration file is present.",
    limitation: "Does not check whether pipelines pass, what they run, or whether CI is configured outside the repository.",
    evidence: paths.filter((p) => CI_PATTERNS.some(([re]) => re.test(p))).slice(0, 5),
  });

  return checks;
}
