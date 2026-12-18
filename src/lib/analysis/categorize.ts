import type { Commit } from "@/lib/types";
import { subjectOf } from "./text";

export const CATEGORIES = ["feature", "fix", "refactor", "perf", "docs", "test", "build", "ci", "deps", "style", "chore", "release", "revert", "merge", "other"] as const;
export type Category = (typeof CATEGORIES)[number];

export const CATEGORY_LABEL: Record<Category, string> = {
  feature: "Feature",
  fix: "Bug fix",
  refactor: "Refactor",
  perf: "Performance",
  docs: "Docs",
  test: "Tests",
  build: "Build",
  ci: "CI",
  deps: "Dependencies",
  style: "Style",
  chore: "Chore",
  release: "Release",
  revert: "Revert",
  merge: "Merge",
  other: "Other",
};

/**
 * How we know the category:
 * - structure: from the commit graph (merge commits have 2+ parents)
 * - conventional: an explicit Conventional Commits prefix written by the author
 * - files: every changed file is docs/tests/CI
 * - keyword: inferred from words in the subject line (least certain)
 */
export type CategorySource = "structure" | "conventional" | "files" | "keyword" | "none";

export interface Classification {
  category: Category;
  source: CategorySource;
  scope: string | null;
  breaking: boolean;
}

const CONVENTIONAL: Record<string, Category> = {
  feat: "feature",
  feature: "feature",
  fix: "fix",
  bugfix: "fix",
  hotfix: "fix",
  refactor: "refactor",
  perf: "perf",
  docs: "docs",
  doc: "docs",
  test: "test",
  tests: "test",
  build: "build",
  ci: "ci",
  chore: "chore",
  style: "style",
  revert: "revert",
  release: "release",
  deps: "deps",
  dep: "deps",
};

const KEYWORDS: [Category, RegExp][] = [
  ["revert", /^revert\b/i],
  ["release", /^(release|prepare (for )?release|version bump|bump version|cut release|v?\d+\.\d+\.\d+(\s|$))/i],
  ["deps", /^(bump|upgrade|update) \S+ (from|to) |\bdependabot\b|\brenovate\b|^(update|upgrade|bump) (deps|dependencies|dependency)\b/i],
  ["fix", /^(fix|fixes|fixed|fixing|bugfix|hotfix|patch|resolve[sd]?|correct(s|ed)?|repair|prevent|handle|avoid)\b|\b(bug|crash|regression|broken|typo|error|issue #?\d+)\b/i],
  ["refactor", /^(refactor|restructure|reorganize|reorganise|rework|rewrite|clean ?up|simplify|extract|split|move|rename|consolidate|tidy|decouple|modernize)\b/i],
  ["perf", /^(optimi[sz]e|speed up|improve performance|perf)\b|\b(faster|performance|memory usage|latency)\b/i],
  ["docs", /^(docs?|document|readme|changelog|comment)\b|\b(readme|documentation|changelog)\b/i],
  ["test", /^(test|tests|testing|spec|add tests?)\b|\b(unit tests?|test coverage|e2e|specs?)\b/i],
  ["ci", /^ci\b|\b(github actions|workflow|travis|circleci|pipeline)\b/i],
  ["build", /^(build|webpack|vite|rollup|babel|tsconfig|eslint config|configure|setup|set up)\b|\b(dockerfile|makefile|build system)\b/i],
  ["style", /^(format|lint|prettier|style|whitespace|indent)\b|\b(formatting|linting)\b/i],
  ["feature", /^(add|adds|added|implement|implements|implemented|introduce|introduces|create|support|enable|allow|new|initial|init|feat|feature|expose|provide|extend|integrate)\b/i],
  ["chore", /^(chore|update|updates|bump|cleanup|misc|maintenance|wip)\b/i],
];

const DOC_FILE = /(^|\/)(docs?|documentation)\/|\.(md|mdx|rst|txt|adoc)$|(^|\/)(README|CHANGELOG|LICENSE|CONTRIBUTING)[^/]*$/i;
const TEST_FILE = /(^|\/)(__tests__|tests?|spec|specs|e2e|__mocks__)\/|\.(test|spec)\.[a-z0-9]+$|_test\.(go|py|rb)$|(^|\/)test_[^/]+\.py$/i;
const CI_FILE = /^\.github\/workflows\/|^\.gitlab-ci\.yml$|^\.circleci\/|^\.travis\.yml$|^azure-pipelines\.yml$|^Jenkinsfile$|^\.buildkite\//i;

export function classifyCommit(commit: Pick<Commit, "message" | "parents" | "files">): Classification {
  const subject = subjectOf(commit.message);
  if (commit.parents.length > 1 || /^Merge (pull request|branch|remote-tracking branch|tag) /i.test(subject)) {
    return { category: "merge", source: "structure", scope: null, breaking: false };
  }
  const conv = /^([a-zA-Z]+)(?:\(([^)]{1,60})\))?(!)?:\s+\S/.exec(subject);
  if (conv) {
    const type = conv[1].toLowerCase();
    let category = CONVENTIONAL[type];
    const scope = conv[2]?.trim() || null;
    if (category === "chore" && scope && /^deps?(-dev)?$/i.test(scope)) category = "deps";
    if (category === "build" && scope && /^deps?(-dev)?$/i.test(scope)) category = "deps";
    if (category) {
      return { category, source: "conventional", scope, breaking: Boolean(conv[3]) || /BREAKING CHANGE/.test(commit.message) };
    }
  }
  if (commit.files && commit.files.length > 0) {
    const names = commit.files.map((f) => f.filename);
    if (names.every((n) => CI_FILE.test(n))) return { category: "ci", source: "files", scope: null, breaking: false };
    if (names.every((n) => DOC_FILE.test(n))) return { category: "docs", source: "files", scope: null, breaking: false };
    if (names.every((n) => TEST_FILE.test(n))) return { category: "test", source: "files", scope: null, breaking: false };
  }
  for (const [category, re] of KEYWORDS) {
    if (re.test(subject)) return { category, source: "keyword", scope: null, breaking: /BREAKING CHANGE/.test(commit.message) };
  }
  return { category: "other", source: "none", scope: null, breaking: false };
}

export function isDocPath(p: string) {
  return DOC_FILE.test(p);
}
export function isTestPath(p: string) {
  return TEST_FILE.test(p);
}
export function isCiPath(p: string) {
  return CI_FILE.test(p);
}

/** Categories that represent product work, used to describe what a period was "about". */
export const WORK_CATEGORIES: Category[] = ["feature", "fix", "refactor", "perf", "docs", "test", "build", "ci", "deps", "style", "chore", "release", "revert"];
