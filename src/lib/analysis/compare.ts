import type { Analysis } from "@/lib/types";
import { DAY, derive, monthKey, monthRange, tagDates } from "./derive";

export type CompareWindow = "last12" | "last36" | "overlap" | "all";

export interface RepoWindowMetrics {
  fullName: string;
  ageDays: number;
  stars: number;
  forks: number;
  commits: number;
  authors: number;
  activeMonths: number;
  releases: number;
  releasesPerYear: number | null;
  commitsPerMonth: number;
  topLanguages: { name: string; share: number }[];
  /** True when the window starts before the earliest analyzed commit of an incomplete history. */
  lowerBound: boolean;
  limitations: string[];
}

export interface Comparison {
  window: { from: number; to: number; label: string };
  a: RepoWindowMetrics;
  b: RepoWindowMetrics;
  series: { month: string; a: number; b: number }[];
}

export function windowFor(kind: CompareWindow, a: Analysis, b: Analysis, now = Date.now()): { from: number; to: number; label: string } {
  const da = derive(a);
  const db = derive(b);
  if (kind === "last12") return { from: now - 365 * DAY, to: now, label: "Last 12 months" };
  if (kind === "last36") return { from: now - 3 * 365 * DAY, to: now, label: "Last 3 years" };
  const firstA = da.first?.time ?? now;
  const firstB = db.first?.time ?? now;
  if (kind === "overlap") {
    const from = Math.max(firstA, firstB);
    const to = Math.min(da.last?.time ?? now, db.last?.time ?? now);
    return from <= to ? { from, to, label: "Overlapping analyzed history" } : { from: now - 365 * DAY, to: now, label: "Last 12 months (histories do not overlap)" };
  }
  return { from: Math.min(firstA, firstB), to: now, label: "All analyzed history" };
}

function metrics(an: Analysis, from: number, to: number, now: number): RepoWindowMetrics {
  const d = derive(an);
  const inWin = d.main.filter((c) => c.time >= from && c.time <= to);
  const months = new Set(inWin.map((c) => monthKey(c.time)));
  const tags = tagDates(an, d);
  const rel = tags.filter((t) => t.time >= from && t.time <= to && (t.release || !an.releases.length));
  const years = Math.max((to - from) / (365.25 * DAY), 1 / 12);
  const totalBytes = Object.values(an.languages).reduce((x, y) => x + y, 0);
  const lowerBound = !an.coverage.complete && (d.first?.time ?? 0) > from;
  const limitations: string[] = [];
  if (lowerBound) limitations.push(`History before ${new Date(d.first?.time ?? 0).toISOString().slice(0, 10)} was not fetched; counts are lower bounds.`);
  if (!an.coverage.contributorsComplete) limitations.push("Contributor list from GitHub is partial.");
  if (!an.releases.length && an.tags.length) limitations.push("No GitHub releases; tags are used and only tags on analyzed commits have dates.");
  const monthsInWindow = monthRange(from, to).length || 1;
  return {
    fullName: an.repo.fullName,
    ageDays: Math.round((now - Date.parse(an.repo.createdAt)) / DAY),
    stars: an.repo.stars,
    forks: an.repo.forks,
    commits: inWin.length,
    authors: new Set(inWin.map((c) => c.authorKey)).size,
    activeMonths: months.size,
    releases: rel.length,
    releasesPerYear: rel.length ? Math.round((rel.length / years) * 10) / 10 : null,
    commitsPerMonth: Math.round((inWin.length / monthsInWindow) * 10) / 10,
    topLanguages: Object.entries(an.languages)
      .sort((x, y) => y[1] - x[1])
      .slice(0, 5)
      .map(([name, bytes]) => ({ name, share: totalBytes ? bytes / totalBytes : 0 })),
    lowerBound,
    limitations,
  };
}

export function compareRepos(a: Analysis, b: Analysis, kind: CompareWindow, now = Date.now()): Comparison {
  const window = windowFor(kind, a, b, now);
  const da = derive(a);
  const db = derive(b);
  const count = (list: typeof da.main) => {
    const m = new Map<string, number>();
    for (const c of list) if (c.time >= window.from && c.time <= window.to) m.set(monthKey(c.time), (m.get(monthKey(c.time)) ?? 0) + 1);
    return m;
  };
  const ca = count(da.main);
  const cb = count(db.main);
  const series = monthRange(window.from, window.to).map((month) => ({ month, a: ca.get(month) ?? 0, b: cb.get(month) ?? 0 }));
  return { window, a: metrics(a, window.from, window.to, now), b: metrics(b, window.from, window.to, now), series };
}
