import type { Analysis } from "@/lib/types";
import { DAY, type Derived, derive } from "./derive";

export interface JourneyItem {
  name: string;
  title: string;
  time: number;
  isRelease: boolean;
  prerelease: boolean;
  body: string | null;
  htmlUrl: string | null;
  sha: string | null;
  daysSincePrevious: number | null;
  /** Commits reachable from this tag but not from the previous one, within analyzed data. */
  commitsSincePrevious: number | null;
  /** True when the count is exact (both tags and everything between were fetched). */
  countExact: boolean;
  author: string | null;
}

function ancestors(start: string, d: Derived): Set<string> | null {
  if (!d.bySha.has(start)) return null;
  const seen = new Set<string>();
  const stack = [start];
  while (stack.length) {
    const s = stack.pop()!;
    if (seen.has(s)) continue;
    const c = d.bySha.get(s);
    if (!c) continue;
    seen.add(s);
    for (const p of c.parents) stack.push(p);
  }
  return seen;
}

/** Release journey from GitHub releases plus tags that have no release. */
export function releaseJourney(analysis: Analysis, dIn?: Derived): JourneyItem[] {
  const d = dIn ?? derive(analysis);
  const tagSha = new Map(analysis.tags.map((t) => [t.name, t.sha]));
  const items: Omit<JourneyItem, "daysSincePrevious" | "commitsSincePrevious" | "countExact">[] = [];
  const seen = new Set<string>();
  for (const r of analysis.releases) {
    const time = Date.parse(r.publishedAt ?? r.createdAt);
    if (!Number.isFinite(time)) continue;
    seen.add(r.tagName);
    items.push({ name: r.tagName, title: r.name || r.tagName, time, isRelease: true, prerelease: r.prerelease, body: r.body, htmlUrl: r.htmlUrl, sha: tagSha.get(r.tagName) ?? null, author: r.author });
  }
  for (const t of analysis.tags) {
    if (seen.has(t.name)) continue;
    const c = d.bySha.get(t.sha);
    if (!c) continue; // date unknown without fetching the tagged commit
    items.push({ name: t.name, title: t.name, time: c.time, isRelease: false, prerelease: false, body: null, htmlUrl: `https://github.com/${analysis.repo.fullName}/tree/${encodeURIComponent(t.name)}`, sha: t.sha, author: null });
  }
  items.sort((a, b) => a.time - b.time || a.name.localeCompare(b.name));

  const ancestorCache = new Map<string, Set<string> | null>();
  const anc = (sha: string | null) => {
    if (!sha) return null;
    if (!ancestorCache.has(sha)) ancestorCache.set(sha, ancestors(sha, d));
    return ancestorCache.get(sha)!;
  };
  const complete = analysis.coverage.complete;

  return items.map((it, i) => {
    const prev = items[i - 1];
    let commitsSincePrevious: number | null = null;
    let countExact = false;
    const a = anc(it.sha);
    if (a) {
      if (prev) {
        const b = anc(prev.sha);
        if (b) {
          let n = 0;
          for (const s of a) if (!b.has(s)) n++;
          commitsSincePrevious = n;
          countExact = complete || [...a].every((s) => d.bySha.get(s)!.parents.every((p) => d.bySha.has(p)) || b.has(s));
        }
      } else {
        commitsSincePrevious = a.size;
        countExact = complete;
      }
    }
    return { ...it, daysSincePrevious: prev ? Math.round((it.time - prev.time) / DAY) : null, commitsSincePrevious, countExact };
  });
}
