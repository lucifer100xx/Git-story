import { ANALYSIS_VERSION, type Analysis, type Branch, type Commit, type FileChange, type Release, type Tag } from "@/lib/types";
import { DEMO_OWNER, DEMO_REPO } from "@/lib/validation/repo";

/**
 * DEMO MODE ONLY. A fictional repository ("aurora-notes") generated with a
 * seeded PRNG so the demo is identical on every visit. None of these people,
 * commits or releases exist. The UI labels this dataset as demo data
 * everywhere it appears, and it never links to GitHub.
 */

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const AUTHORS = ["Mara Lindqvist", "Tobias Okafor", "Yuki Tanaka", "Priya Raman", "Leo Fontaine", "Sam Oduya", "Ines Carvalho"];

const AREAS: Record<string, string[]> = {
  editor: ["src/editor/Editor.tsx", "src/editor/keymap.ts", "src/editor/markdown.ts", "src/editor/toolbar.tsx"],
  sync: ["src/sync/client.ts", "src/sync/conflicts.ts", "src/sync/queue.ts"],
  search: ["src/search/index.ts", "src/search/tokenizer.ts", "src/search/SearchPanel.tsx"],
  storage: ["src/storage/db.ts", "src/storage/migrations.ts", "src/storage/notes.ts"],
  ui: ["src/ui/Sidebar.tsx", "src/ui/theme.css", "src/ui/NoteList.tsx"],
  docs: ["README.md", "docs/architecture.md", "docs/sync-protocol.md", "CHANGELOG.md"],
  tests: ["tests/editor.test.ts", "tests/sync.test.ts", "tests/search.test.ts", "tests/storage.test.ts"],
  ci: [".github/workflows/ci.yml", ".github/workflows/release.yml"],
  build: ["package.json", "vite.config.ts", "tsconfig.json"],
};

const SUBJECTS: Record<string, string[]> = {
  feature: ["add {x} support to {a}", "implement {x} in {a}", "introduce {x} for {a}", "support {x} in {a}"],
  fix: ["fix {x} in {a}", "fix crash when {x} in {a}", "handle empty {x} in {a}", "prevent duplicate {x} in {a}"],
  refactor: ["refactor {a} {x}", "extract {x} from {a}", "simplify {a} {x} handling", "restructure {a} module"],
  docs: ["document {a} {x}", "update README for {x}", "docs: explain {a} {x}"],
  test: ["add tests for {a} {x}", "cover {x} edge cases in {a}"],
  build: ["build: upgrade bundler config", "build: tune {a} chunking"],
  ci: ["ci: cache dependencies", "ci: run {a} tests on pull requests"],
  deps: ["chore(deps): bump vite from 5.{n}.0 to 5.{m}.0", "chore(deps): update lockfile"],
};

const THINGS: Record<string, string[]> = {
  editor: ["checklists", "slash commands", "code blocks", "undo history", "table editing", "word count"],
  sync: ["offline queue", "conflict markers", "retry backoff", "delta updates", "device pairing"],
  search: ["fuzzy matching", "tag filters", "result highlighting", "index rebuild"],
  storage: ["schema migrations", "attachments", "note versions", "bulk export"],
  ui: ["dark theme", "keyboard shortcuts", "sidebar folders", "drag and drop"],
  docs: ["setup", "sync protocol", "architecture"],
  tests: ["parser", "queue", "migrations"],
  ci: ["matrix", "lint"],
  build: ["bundle"],
};

interface Phase {
  months: number;
  weights: Record<string, number>;
  areas: string[];
  authors: number[];
  perWeek: number;
  release?: string;
  gapAfterDays?: number;
}

const PHASES: Phase[] = [
  { months: 3, weights: { feature: 6, build: 2, docs: 1, fix: 1 }, areas: ["editor", "storage", "ui"], authors: [0, 0, 0, 1], perWeek: 5, release: "v0.1.0" },
  { months: 5, weights: { feature: 6, fix: 2, test: 1, docs: 1 }, areas: ["editor", "sync", "ui"], authors: [0, 1, 1, 2], perWeek: 4, release: "v0.5.0" },
  { months: 2, weights: { fix: 6, test: 2, feature: 1, docs: 1 }, areas: ["sync", "editor", "storage"], authors: [0, 1, 2, 3], perWeek: 5, release: "v1.0.0", gapAfterDays: 74 },
  { months: 4, weights: { refactor: 6, test: 2, fix: 1, feature: 1 }, areas: ["storage", "sync"], authors: [0, 3, 3, 4], perWeek: 3, release: "v1.1.0" },
  { months: 5, weights: { feature: 5, fix: 2, docs: 1, ci: 1, deps: 1 }, areas: ["search", "ui", "editor"], authors: [0, 3, 4, 5, 2], perWeek: 4, release: "v2.0.0" },
  { months: 4, weights: { fix: 3, feature: 2, deps: 2, docs: 1, test: 1 }, areas: ["search", "sync", "ui"], authors: [3, 4, 5, 6, 0], perWeek: 3, release: "v2.1.0" },
  { months: 3, weights: { feature: 2, fix: 2, deps: 2, refactor: 1, ci: 1 }, areas: ["editor", "ui", "storage"], authors: [3, 5, 6, 0], perWeek: 2 },
];

/** Anchored to the start of the UTC day so server and client render the same dataset. */
export function buildDemoAnalysis(now = Math.floor(Date.now() / 86_400_000) * 86_400_000): Analysis {
  const rand = mulberry32(20240611);
  const pick = <T,>(arr: T[]) => arr[Math.floor(rand() * arr.length)];
  const hex = () => Array.from({ length: 40 }, () => "0123456789abcdef"[Math.floor(rand() * 16)]).join("");
  const weighted = (w: Record<string, number>) => {
    const total = Object.values(w).reduce((a, b) => a + b, 0);
    let r = rand() * total;
    for (const [k, v] of Object.entries(w)) {
      r -= v;
      if (r <= 0) return k;
    }
    return Object.keys(w)[0];
  };

  const totalMonths = PHASES.reduce((a, p) => a + p.months, 0);
  const totalGap = PHASES.reduce((a, p) => a + (p.gapAfterDays ?? 0), 0);
  const DAY = 86_400_000;
  let t = now - (totalMonths * 30.4 + totalGap + 3) * DAY;
  const created = t - 2 * DAY;

  const commits: Commit[] = [];
  let mainHead: string | null = null;
  let pr = 1;
  const tags: Tag[] = [];
  const releases: Release[] = [];
  const unmerged: { name: string; sha: string }[] = [];

  const makeFiles = (category: string, area: string): FileChange[] => {
    const pool =
      category === "docs" ? AREAS.docs : category === "test" ? AREAS.tests : category === "ci" ? AREAS.ci : category === "deps" || category === "build" ? AREAS.build : AREAS[area];
    const n = 1 + Math.floor(rand() * Math.min(3, pool.length));
    const chosen = new Set<string>();
    while (chosen.size < n) chosen.add(pick(pool));
    if (category === "feature" && rand() < 0.5) chosen.add(pick(AREAS.tests));
    return [...chosen].map((filename) => {
      const big = category === "refactor" ? 4 : category === "feature" ? 3 : 1;
      return { filename, status: "modified", additions: Math.floor(rand() * 60 * big) + 1, deletions: Math.floor(rand() * 30 * big) };
    });
  };

  const makeCommit = (subject: string, author: string, time: number, parents: string[], files: FileChange[], body = ""): Commit => {
    const sha = hex();
    const iso = new Date(time).toISOString();
    const additions = files.reduce((a, f) => a + f.additions, 0);
    const deletions = files.reduce((a, f) => a + f.deletions, 0);
    const c: Commit = { sha, parents, message: body ? `${subject}\n\n${body}` : subject, authorName: author, authorLogin: null, authorAvatar: null, date: iso, committerDate: iso, htmlUrl: "", additions, deletions, changedFiles: files.length, files };
    commits.push(c);
    return c;
  };

  const subjectFor = (category: string, area: string) => {
    const tmpl = pick(SUBJECTS[category] ?? SUBJECTS.feature);
    const s = tmpl.replace("{x}", pick(THINGS[area] ?? ["things"])).replace("{a}", area).replace("{n}", String(1 + Math.floor(rand() * 4))).replace("{m}", String(5 + Math.floor(rand() * 3)));
    if (/^[a-z]+(\(.+\))?:/.test(s)) return s;
    const conventional = rand() < 0.55;
    const prefix = { feature: "feat", fix: "fix", refactor: "refactor", docs: "docs", test: "test", build: "build", ci: "ci", deps: "chore" }[category] ?? "chore";
    if (conventional) return `${prefix}(${area}): ${s}`;
    return s.charAt(0).toUpperCase() + s.slice(1);
  };

  // Origin commit
  const first = makeCommit("Initial commit", AUTHORS[0], t, [], [
    { filename: "README.md", status: "added", additions: 12, deletions: 0 },
    { filename: "package.json", status: "added", additions: 28, deletions: 0 },
    { filename: "src/editor/Editor.tsx", status: "added", additions: 140, deletions: 0 },
  ]);
  mainHead = first.sha;

  for (const phase of PHASES) {
    const end = t + phase.months * 30.4 * DAY;
    while (t < end) {
      t += (7 / phase.perWeek) * DAY * (0.4 + rand() * 1.2);
      if (t >= end || t >= now - 6 * DAY) break;
      const category = weighted(phase.weights);
      const area = pick(phase.areas);
      const author = AUTHORS[pick(phase.authors)];
      if (category === "feature" && rand() < 0.35) {
        // Feature branch with 2-4 commits, merged by pull request.
        const branch = `${author.split(" ")[0].toLowerCase()}/${pick(THINGS[area]).replace(/\s+/g, "-")}`;
        let head = mainHead!;
        const count = 2 + Math.floor(rand() * 3);
        const title = subjectFor("feature", area).replace(/^feat\([^)]*\):\s*/, "");
        let bt = t;
        for (let i = 0; i < count; i++) {
          bt += DAY * (0.2 + rand());
          const c = makeCommit(i === 0 ? subjectFor("feature", area) : subjectFor(pick(["feature", "test", "fix"]), area), author, bt, [head], makeFiles(i === 0 ? "feature" : "test", area));
          head = c.sha;
        }
        if (rand() < 0.08 && unmerged.length < 3 && !unmerged.some((u) => u.name === branch)) {
          unmerged.push({ name: branch, sha: head });
          continue;
        }
        t = bt + DAY * 0.3;
        const merger = AUTHORS[pick(phase.authors)];
        const m = makeCommit(`Merge pull request #${pr} from ${branch}`, merger, t, [mainHead!, head], [], title.charAt(0).toUpperCase() + title.slice(1));
        pr++;
        mainHead = m.sha;
      } else {
        const c = makeCommit(subjectFor(category, area), author, t, [mainHead!], makeFiles(category, area));
        mainHead = c.sha;
      }
    }
    if (phase.release) {
      const rc = makeCommit(`chore(release): ${phase.release}`, AUTHORS[0], t + DAY * 0.5, [mainHead!], [{ filename: "CHANGELOG.md", status: "modified", additions: 18, deletions: 0 }, { filename: "package.json", status: "modified", additions: 1, deletions: 1 }]);
      mainHead = rc.sha;
      t = Date.parse(rc.date);
      tags.push({ name: phase.release, sha: rc.sha });
      releases.push({
        id: releases.length + 1,
        tagName: phase.release,
        name: `Aurora Notes ${phase.release}`,
        body: `## Highlights\n\n- ${pick(["Faster", "Smoother", "More reliable"])} ${pick(phase.areas)} experience\n- Work from ${phase.areas.map((a) => `\`${a}\``).join(", ")}\n\n_This is fictional demo data._`,
        draft: false,
        prerelease: false,
        createdAt: new Date(t).toISOString(),
        publishedAt: new Date(t + 3600_000).toISOString(),
        htmlUrl: "",
        author: AUTHORS[0],
      });
    }
    if (phase.gapAfterDays) t += phase.gapAfterDays * DAY;
  }

  // Newest first, default branch first (merged branch commits are reachable from main).
  const bySha = new Map(commits.map((c) => [c.sha, c]));
  const reach = new Set<string>();
  const stack = [mainHead!];
  while (stack.length) {
    const s = stack.pop()!;
    if (reach.has(s)) continue;
    reach.add(s);
    stack.push(...(bySha.get(s)?.parents ?? []));
  }
  const byTime = (a: Commit, b: Commit) => Date.parse(b.date) - Date.parse(a.date);
  const mainCommits = commits.filter((c) => reach.has(c.sha)).sort(byTime);
  const extra = commits.filter((c) => !reach.has(c.sha)).sort(byTime);

  const authorCounts = new Map<string, number>();
  for (const c of mainCommits) authorCounts.set(c.authorName, (authorCounts.get(c.authorName) ?? 0) + 1);
  const branches: Branch[] = [{ name: "main", sha: mainHead!, protected: true }, ...unmerged.map((u) => ({ name: u.name, sha: u.sha, protected: false }))];

  const tree = [
    "README.md", "CHANGELOG.md", "CONTRIBUTING.md", "LICENSE", "package.json", "tsconfig.json", "vite.config.ts", "vitest.config.ts",
    ".github/workflows/ci.yml", ".github/workflows/release.yml", "docs/architecture.md", "docs/sync-protocol.md",
    ...Object.values(AREAS).flat().filter((p) => p.startsWith("src/") || p.startsWith("tests/")),
  ];
  const dirs = new Set<string>();
  for (const p of tree) {
    const parts = p.split("/");
    for (let i = 1; i < parts.length; i++) dirs.add(parts.slice(0, i).join("/"));
  }

  return {
    version: ANALYSIS_VERSION,
    id: `demo:${DEMO_OWNER}/${DEMO_REPO}`,
    scope: "demo",
    fetchedAt: new Date(now).toISOString(),
    durationMs: 0,
    repo: {
      owner: DEMO_OWNER,
      name: DEMO_REPO,
      fullName: "demo/aurora-notes",
      description: "Fictional demo repository: a local-first notes app. All data on these pages is generated for demonstration.",
      htmlUrl: "",
      homepage: null,
      stars: 1284,
      forks: 96,
      watchers: 31,
      openIssues: 23,
      defaultBranch: "main",
      createdAt: new Date(created).toISOString(),
      updatedAt: new Date(now).toISOString(),
      pushedAt: mainCommits[0]?.date ?? null,
      private: false,
      archived: false,
      fork: false,
      license: "MIT",
      topics: ["notes", "local-first", "demo"],
      sizeKb: 4120,
      ownerAvatar: null,
    },
    languages: { TypeScript: 412_330, CSS: 48_120, HTML: 6_240, JavaScript: 3_100 },
    contributors: [...authorCounts.entries()].sort((a, b) => b[1] - a[1]).map(([name, n]) => ({ login: name, avatar: null, htmlUrl: null, contributions: n, type: "User" })),
    branches,
    tags: [...tags].reverse(),
    releases: [...releases].reverse(),
    commits: [...mainCommits, ...extra],
    tree: { entries: [...[...dirs].map((path) => ({ path, type: "tree" as const })), ...tree.map((path) => ({ path, type: "blob" as const, size: 1000 + Math.floor(rand() * 9000) }))], truncated: false },
    coverage: {
      commitsFetched: mainCommits.length,
      totalCommits: mainCommits.length,
      complete: true,
      commitLimit: 10_000,
      branchesLoaded: unmerged.map((u) => u.name),
      branchesTotal: branches.length,
      branchesComplete: true,
      fileDetailCommits: mainCommits.filter((c) => c.parents.length <= 1).length,
      statsSource: "details",
      contributorsComplete: true,
      releasesComplete: true,
      tagsComplete: true,
      treeAvailable: true,
      treeTruncated: false,
      notes: ["Demo mode: this is a fictional, generated repository."],
    },
    rateLimit: null,
  };
}
