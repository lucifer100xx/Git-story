import type { Analysis, Commit } from "@/lib/types";
import { type Category, type CategorySource, classifyCommit } from "./categorize";
import { subjectOf } from "./text";

export interface EnrichedCommit extends Commit {
  subject: string;
  category: Category;
  categorySource: CategorySource;
  scopeLabel: string | null;
  breaking: boolean;
  time: number;
  authorKey: string;
  authorDisplay: string;
  /** Reachable from the default branch head within analyzed data. */
  onDefault: boolean;
}

export interface AuthorStat {
  key: string;
  login: string | null;
  name: string;
  display: string;
  avatar: string | null;
  commits: number;
  first: number;
  last: number;
  additions: number;
  deletions: number;
  categories: Partial<Record<Category, number>>;
  /** 'YYYY-MM' -> commits */
  months: Map<string, number>;
  /** 'YYYY-MM-DD' -> commits */
  days: Map<string, number>;
  /** path -> times changed (only from commits with file details) */
  files: Map<string, number>;
}

export interface MonthBucket {
  month: string;
  commits: number;
  additions: number;
  deletions: number;
  authors: number;
  categories: Partial<Record<Category, number>>;
}

export interface Derived {
  all: EnrichedCommit[];
  /** Default-branch commits, newest first. */
  main: EnrichedCommit[];
  /** Default-branch commits, oldest first. */
  chronological: EnrichedCommit[];
  bySha: Map<string, EnrichedCommit>;
  children: Map<string, string[]>;
  authors: AuthorStat[];
  months: MonthBucket[];
  categoryCounts: Partial<Record<Category, number>>;
  hasLineStats: boolean;
  hasFileDetails: boolean;
  tagsBySha: Map<string, string[]>;
  branchesBySha: Map<string, string[]>;
  first: EnrichedCommit | null;
  last: EnrichedCommit | null;
}

export const DAY = 86_400_000;

export function monthKey(t: number): string {
  const d = new Date(t);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function dayKey(t: number): string {
  return new Date(t).toISOString().slice(0, 10);
}

/** Every month between two timestamps inclusive, as 'YYYY-MM'. */
export function monthRange(from: number, to: number): string[] {
  const out: string[] = [];
  const d = new Date(from);
  let y = d.getUTCFullYear();
  let m = d.getUTCMonth();
  const end = new Date(to);
  const ey = end.getUTCFullYear();
  const em = end.getUTCMonth();
  while (y < ey || (y === ey && m <= em)) {
    out.push(`${y}-${String(m + 1).padStart(2, "0")}`);
    m++;
    if (m === 12) {
      m = 0;
      y++;
    }
    if (out.length > 1200) break;
  }
  return out;
}

export function authorKeyOf(c: Pick<Commit, "authorLogin" | "authorName">): string {
  return c.authorLogin ? c.authorLogin.toLowerCase() : `name:${c.authorName.trim().toLowerCase()}`;
}

export function enrichCommit(c: Commit, onDefault: boolean): EnrichedCommit {
  const cls = classifyCommit(c);
  const t = Date.parse(c.date);
  return {
    ...c,
    subject: subjectOf(c.message),
    category: cls.category,
    categorySource: cls.source,
    scopeLabel: cls.scope,
    breaking: cls.breaking,
    time: Number.isFinite(t) ? t : 0,
    authorKey: authorKeyOf(c),
    authorDisplay: c.authorLogin ?? c.authorName,
    onDefault,
  };
}

const cache = new WeakMap<Analysis, Derived>();

export function derive(analysis: Analysis): Derived {
  const hit = cache.get(analysis);
  if (hit) return hit;
  const d = computeDerived(analysis);
  cache.set(analysis, d);
  return d;
}

function computeDerived(analysis: Analysis): Derived {
  const mainCount = analysis.coverage.commitsFetched;
  const mainSet = new Set(analysis.commits.slice(0, mainCount).map((c) => c.sha));

  const all: EnrichedCommit[] = analysis.commits.map((c) => enrichCommit(c, mainSet.has(c.sha)));
  const bySha = new Map(all.map((c) => [c.sha, c]));
  const children = new Map<string, string[]>();
  for (const c of all) {
    for (const p of c.parents) {
      const arr = children.get(p);
      if (arr) arr.push(c.sha);
      else children.set(p, [c.sha]);
    }
  }

  const main = all.filter((c) => c.onDefault);
  const chronological = [...main].sort((a, b) => a.time - b.time || a.sha.localeCompare(b.sha));

  const authorsMap = new Map<string, AuthorStat>();
  const monthsMap = new Map<string, MonthBucket & { authorSet: Set<string> }>();
  const categoryCounts: Partial<Record<Category, number>> = {};
  let hasLineStats = false;
  let hasFileDetails = false;

  for (const c of main) {
    categoryCounts[c.category] = (categoryCounts[c.category] ?? 0) + 1;
    if (c.additions !== undefined) hasLineStats = true;
    if (c.files) hasFileDetails = true;

    let a = authorsMap.get(c.authorKey);
    if (!a) {
      a = {
        key: c.authorKey,
        login: c.authorLogin,
        name: c.authorName,
        display: c.authorDisplay,
        avatar: c.authorAvatar,
        commits: 0,
        first: c.time,
        last: c.time,
        additions: 0,
        deletions: 0,
        categories: {},
        months: new Map(),
        days: new Map(),
        files: new Map(),
      };
      authorsMap.set(c.authorKey, a);
    }
    a.commits++;
    a.first = Math.min(a.first, c.time);
    a.last = Math.max(a.last, c.time);
    a.additions += c.additions ?? 0;
    a.deletions += c.deletions ?? 0;
    a.categories[c.category] = (a.categories[c.category] ?? 0) + 1;
    if (!a.avatar && c.authorAvatar) a.avatar = c.authorAvatar;
    const mk = monthKey(c.time);
    a.months.set(mk, (a.months.get(mk) ?? 0) + 1);
    const dk = dayKey(c.time);
    a.days.set(dk, (a.days.get(dk) ?? 0) + 1);
    for (const f of c.files ?? []) a.files.set(f.filename, (a.files.get(f.filename) ?? 0) + 1);

    let m = monthsMap.get(mk);
    if (!m) {
      m = { month: mk, commits: 0, additions: 0, deletions: 0, authors: 0, categories: {}, authorSet: new Set() };
      monthsMap.set(mk, m);
    }
    m.commits++;
    m.additions += c.additions ?? 0;
    m.deletions += c.deletions ?? 0;
    m.categories[c.category] = (m.categories[c.category] ?? 0) + 1;
    m.authorSet.add(c.authorKey);
  }

  const first = chronological[0] ?? null;
  const last = chronological[chronological.length - 1] ?? null;
  const months: MonthBucket[] = first && last
    ? monthRange(first.time, last.time).map((month) => {
        const m = monthsMap.get(month);
        return m
          ? { month, commits: m.commits, additions: m.additions, deletions: m.deletions, authors: m.authorSet.size, categories: m.categories }
          : { month, commits: 0, additions: 0, deletions: 0, authors: 0, categories: {} };
      })
    : [];

  const tagsBySha = new Map<string, string[]>();
  for (const t of analysis.tags) tagsBySha.set(t.sha, [...(tagsBySha.get(t.sha) ?? []), t.name]);
  const branchesBySha = new Map<string, string[]>();
  for (const b of analysis.branches) branchesBySha.set(b.sha, [...(branchesBySha.get(b.sha) ?? []), b.name]);

  return {
    all,
    main,
    chronological,
    bySha,
    children,
    authors: [...authorsMap.values()].sort((x, y) => y.commits - x.commits || x.display.localeCompare(y.display)),
    months,
    categoryCounts,
    hasLineStats,
    hasFileDetails,
    tagsBySha,
    branchesBySha,
    first,
    last,
  };
}

export function median(values: number[]): number {
  if (values.length === 0) return 0;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

/** Date of a tag/release: release date if published, else the tagged commit's date when known. */
export function tagDates(analysis: Analysis, d: Derived): { name: string; time: number; sha: string | null; release: boolean }[] {
  const out = new Map<string, { name: string; time: number; sha: string | null; release: boolean }>();
  const tagSha = new Map(analysis.tags.map((t) => [t.name, t.sha]));
  for (const r of analysis.releases) {
    const t = Date.parse(r.publishedAt ?? r.createdAt);
    if (Number.isFinite(t)) out.set(r.tagName, { name: r.tagName, time: t, sha: tagSha.get(r.tagName) ?? null, release: true });
  }
  for (const tag of analysis.tags) {
    if (out.has(tag.name)) continue;
    const c = d.bySha.get(tag.sha);
    if (c) out.set(tag.name, { name: tag.name, time: c.time, sha: tag.sha, release: false });
  }
  return [...out.values()].sort((a, b) => a.time - b.time);
}
