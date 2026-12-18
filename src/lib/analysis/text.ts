/** Text helpers for commit messages. All output is plain text; React escapes it on render. */

export function subjectOf(message: string): string {
  const line = message.split(/\r?\n/, 1)[0] ?? "";
  return line.trim().slice(0, 300);
}

export function bodyOf(message: string): string {
  const idx = message.search(/\r?\n/);
  return idx === -1 ? "" : message.slice(idx).trim();
}

/** "Merge pull request #12 from user/branch" + body "Add login" -> { number: 12, title: "Add login" } */
export function pullRequestOf(message: string): { number: number; title: string | null } | null {
  const subject = subjectOf(message);
  const m = /^Merge pull request #(\d+) from \S+/.exec(subject);
  if (m) {
    const body = bodyOf(message).split(/\r?\n/).map((l) => l.trim()).find(Boolean);
    return { number: Number(m[1]), title: body ?? null };
  }
  const squash = /\(#(\d+)\)\s*$/.exec(subject);
  if (squash) return { number: Number(squash[1]), title: subject.replace(/\s*\(#\d+\)\s*$/, "") };
  return null;
}

const STOPWORDS = new Set(
  `a an and are as at be been but by for from has have in into is it its of on or that the this to was were will with without via not no
  add added adds adding update updated updates updating fix fixed fixes fixing remove removed removes removing use using used make makes made
  change changed changes changing improve improved improves improving refactor refactored refactoring merge merged branch pull request
  feat feature features chore docs doc test tests ci build perf style revert wip minor small more some new initial commit commits
  bump bumps version release support allow allows move moved rename renamed clean cleanup up also when if after before should can
  main master origin dev develop develops main's s t into from so get set all other one two first last`.split(/\s+/),
);

export function tokenize(subject: string): string[] {
  return subject
    .toLowerCase()
    .replace(/^[a-z]+(\([^)]*\))?!?:\s*/, "")
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/#\d+/g, " ")
    .replace(/[0-9a-f]{7,40}/g, " ")
    .split(/[^a-z0-9+#.\-_]+/)
    .map((t) => t.replace(/^[.\-_]+|[.\-_]+$/g, ""))
    .filter((t) => t.length >= 3 && t.length <= 30 && !STOPWORDS.has(t) && !/^\d+$/.test(t) && !/^v?\d+(\.\d+)+$/.test(t));
}

/** Most frequent keywords across subjects (deterministic tie-break by word). */
export function topKeywords(subjects: string[], limit = 5, minCount = 2): { word: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const s of subjects) {
    for (const w of new Set(tokenize(s))) counts.set(w, (counts.get(w) ?? 0) + 1);
  }
  return [...counts.entries()]
    .filter(([, c]) => c >= minCount)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([word, count]) => ({ word, count }));
}

/** Top-level area for a file path: first directory, or the file itself at root. */
export function areaOf(path: string, depth = 1): string {
  const parts = path.split("/");
  if (parts.length === 1) return "(root)";
  const dirs = parts.slice(0, -1);
  // Skip a leading generic folder like src/ or packages/ to get a meaningful area.
  if (depth === 1 && dirs.length > 1 && ["src", "lib", "app", "packages", "pkg", "internal", "cmd", "source"].includes(dirs[0])) {
    return `${dirs[0]}/${dirs[1]}`;
  }
  return dirs.slice(0, depth).join("/");
}

export function humanList(items: string[], max = 3): string {
  const list = items.slice(0, max);
  if (list.length === 0) return "";
  if (list.length === 1) return list[0];
  const extra = items.length - list.length;
  if (extra > 0) return `${list.join(", ")} and ${extra} more`;
  return `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}`;
}

export function pluralize(n: number, word: string, plural = `${word}s`): string {
  return `${n.toLocaleString("en-US")} ${n === 1 ? word : plural}`;
}
