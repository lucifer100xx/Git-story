import type { Analysis } from "@/lib/types";
import { CATEGORY_LABEL, type Category } from "./categorize";
import { DAY, type Derived, type EnrichedCommit, derive, median, monthKey, tagDates } from "./derive";
import { areaOf, humanList, pluralize, pullRequestOf, topKeywords } from "./text";

/**
 * Deterministic story engine. Every statement is computed from fetched data.
 * Statements that depend on interpreting commit messages are flagged
 * `inferred: true` so the UI can label them.
 */

export type ChapterTheme = "origin" | "feature" | "fix" | "refactor" | "docs" | "test" | "maintenance" | "mixed";

export interface StoryEvidence {
  sha: string;
  subject: string;
  htmlUrl: string;
  reason: string;
}

export interface Chapter {
  index: number;
  id: string;
  title: string;
  theme: ChapterTheme;
  themeInferred: boolean;
  start: number;
  end: number;
  commitCount: number;
  authors: { key: string; display: string; avatar: string | null; commits: number }[];
  newAuthors: string[];
  categories: Partial<Record<Category, number>>;
  /** Share of commits whose category came from keywords only. */
  keywordShare: number;
  areas: { name: string; count: number; source: "files" | "scopes" }[];
  keywords: string[];
  releases: { name: string; time: number; release: boolean }[];
  evidence: StoryEvidence[];
  summary: string[];
  isRecent: boolean;
  additions: number | null;
  deletions: number | null;
}

export interface Interlude {
  afterChapter: number;
  start: number;
  end: number;
  days: number;
}

export type MilestoneKind = "origin" | "created" | "release" | "major-release" | "merge" | "contributors" | "commits" | "peak" | "largest" | "inactive" | "refactor" | "stabilization" | "latest";

export interface Milestone {
  id: string;
  kind: MilestoneKind;
  time: number;
  title: string;
  detail: string;
  inferred: boolean;
  sha?: string;
  url?: string;
}

export interface RecentActivity {
  last30: number;
  last90: number;
  previous90: number;
  authors90: number;
  lastCommit: number | null;
  topCategories: { category: Category; count: number }[];
  trend: "up" | "down" | "flat" | "none";
  summary: string;
}

export interface Story {
  chapters: Chapter[];
  interludes: Interlude[];
  milestones: Milestone[];
  recent: RecentActivity;
  inactivityThresholdDays: number;
  partial: boolean;
  intro: string;
}

const THEME_ORDER: ChapterTheme[] = ["feature", "fix", "refactor", "docs", "test", "maintenance"];

function themeOf(categories: Partial<Record<Category, number>>, total: number): { theme: ChapterTheme; share: number } {
  const work = total - (categories.merge ?? 0);
  if (work <= 0) return { theme: "mixed", share: 0 };
  const shares: Record<Exclude<ChapterTheme, "origin" | "mixed">, number> = {
    feature: ((categories.feature ?? 0) + (categories.perf ?? 0)) / work,
    fix: ((categories.fix ?? 0) + (categories.revert ?? 0)) / work,
    refactor: ((categories.refactor ?? 0) + (categories.style ?? 0)) / work,
    docs: (categories.docs ?? 0) / work,
    test: (categories.test ?? 0) / work,
    maintenance: ((categories.build ?? 0) + (categories.ci ?? 0) + (categories.deps ?? 0) + (categories.chore ?? 0) + (categories.release ?? 0)) / work,
  };
  const thresholds = { feature: 0.4, fix: 0.35, refactor: 0.3, docs: 0.4, test: 0.4, maintenance: 0.45 };
  let best: ChapterTheme = "mixed";
  let bestScore = 0;
  for (const t of THEME_ORDER) {
    const key = t as keyof typeof shares;
    const score = shares[key] / thresholds[key];
    if (score >= 1 && score > bestScore) {
      best = t;
      bestScore = score;
    }
  }
  return { theme: best, share: best === "mixed" ? 0 : shares[best as keyof typeof shares] };
}

function prettyArea(a: string): string {
  if (a === "(root)") return "root files";
  return a;
}

const GENERIC_AREA = /^(\(root\)|tests?|__tests__|specs?|e2e|docs?|documentation|examples?|\.github|\.circleci|scripts|vendor|third_party)$/i;

/** Short, human topic for a title: "src/sync" -> "sync". Generic areas are skipped unless nothing else exists. */
function topicCandidates(areas: { name: string }[], keywords: string[], theme: ChapterTheme): string[] {
  const allowGeneric = theme === "test" || theme === "docs" || theme === "maintenance";
  const short = (a: string) => (a === "(root)" ? "root files" : a.split("/").pop() || a);
  const specific = areas.filter((a) => allowGeneric || !GENERIC_AREA.test(a.name.split("/").pop() ?? a.name)).map((a) => short(a.name));
  const out: string[] = [];
  if (specific.length >= 2) out.push(`${specific[0]} and ${specific[1]}`);
  out.push(...specific);
  out.push(...keywords);
  return [...new Set(out)];
}

function titleFor(theme: ChapterTheme, topic: string | null, index: number, releaseName: string | null): string {
  const t = topic ? prettyArea(topic) : null;
  let title: string;
  switch (theme) {
    case "origin":
      title = t ? `Origins: ${t}` : "Origins";
      break;
    case "feature":
      title = t ? `Building ${t}` : "New features";
      break;
    case "fix":
      title = t ? `Stabilizing ${t}` : "Fixes and stabilization";
      break;
    case "refactor":
      title = t ? `Reshaping ${t}` : "Restructuring the code";
      break;
    case "docs":
      title = t ? `Documenting ${t}` : "Documentation";
      break;
    case "test":
      title = t ? `Testing ${t}` : "Test coverage";
      break;
    case "maintenance":
      title = t ? `Tooling and upkeep: ${t}` : "Tooling and upkeep";
      break;
    default:
      title = t ? `Work on ${t}` : `Chapter ${index + 1}`;
  }
  return releaseName ? `${title}, up to ${releaseName}` : title;
}

function formatDuration(ms: number): string {
  const days = Math.max(1, Math.round(ms / DAY));
  if (days < 14) return pluralize(days, "day");
  if (days < 60) return pluralize(Math.round(days / 7), "week");
  if (days < 730) return pluralize(Math.round(days / 30.4), "month");
  const years = days / 365.25;
  return `${years.toFixed(years < 10 ? 1 : 0)} years`;
}

function fmtMonth(t: number): string {
  return new Date(t).toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });
}

interface Segment {
  commits: EnrichedCommit[];
  /** Hard boundary after this segment (inactivity gap). */
  gapAfter: boolean;
  releaseAfter: string | null;
}

/** Split recursively at the largest internal gap until segments are small enough. */
function splitLarge(seg: EnrichedCommit[], maxSize: number, minSpanMs: number): EnrichedCommit[][] {
  if (seg.length <= maxSize || seg[seg.length - 1].time - seg[0].time < minSpanMs) return [seg];
  const lo = Math.floor(seg.length * 0.2);
  const hi = Math.ceil(seg.length * 0.8);
  let bestIdx = Math.floor(seg.length / 2);
  let bestGap = -1;
  for (let i = Math.max(1, lo); i < Math.min(seg.length, hi); i++) {
    const gap = seg[i].time - seg[i - 1].time;
    if (gap > bestGap) {
      bestGap = gap;
      bestIdx = i;
    }
  }
  return [...splitLarge(seg.slice(0, bestIdx), maxSize, minSpanMs), ...splitLarge(seg.slice(bestIdx), maxSize, minSpanMs)];
}

export function buildStory(analysis: Analysis, now = Date.now()): Story {
  const d = derive(analysis);
  return buildStoryFromDerived(analysis, d, now);
}

export function buildStoryFromDerived(analysis: Analysis, d: Derived, now = Date.now()): Story {
  const commits = d.chronological;
  const partial = !analysis.coverage.complete;
  const recent = recentActivity(d, now);
  if (commits.length === 0) {
    return { chapters: [], interludes: [], milestones: [], recent, inactivityThresholdDays: 0, partial, intro: "This repository has no analyzable commits yet." };
  }

  // 1. Inactivity threshold: 8x the median gap, clamped to 30..120 days.
  const gaps = commits.slice(1).map((c, i) => c.time - commits[i].time);
  const threshold = Math.min(120 * DAY, Math.max(30 * DAY, 8 * median(gaps)));

  // 2. Release boundaries (by date)
  const tags = tagDates(analysis, d).filter((t) => t.time >= commits[0].time && t.time <= commits[commits.length - 1].time + DAY);

  // 3. Hard segments split at inactivity gaps, then soft segments at releases.
  const segments: Segment[] = [];
  let current: EnrichedCommit[] = [commits[0]];
  let tagIdx = 0;
  while (tagIdx < tags.length && tags[tagIdx].time < commits[0].time) tagIdx++;
  for (let i = 1; i < commits.length; i++) {
    const prev = commits[i - 1];
    const c = commits[i];
    let releaseBetween: string | null = null;
    while (tagIdx < tags.length && tags[tagIdx].time < c.time) {
      if (tags[tagIdx].time >= prev.time) releaseBetween = tags[tagIdx].name;
      tagIdx++;
    }
    if (c.time - prev.time > threshold) {
      segments.push({ commits: current, gapAfter: true, releaseAfter: releaseBetween });
      current = [c];
    } else if (releaseBetween && current.length >= 3) {
      segments.push({ commits: current, gapAfter: false, releaseAfter: releaseBetween });
      current = [c];
    } else {
      current.push(c);
    }
  }
  segments.push({ commits: current, gapAfter: false, releaseAfter: null });

  // 4. Split oversized segments, then merge tiny ones (never across a gap).
  const n = commits.length;
  const maxSize = Math.max(40, Math.ceil(n / 8));
  const expanded: Segment[] = [];
  for (const s of segments) {
    const parts = splitLarge(s.commits, maxSize, 21 * DAY);
    parts.forEach((p, i) => expanded.push({ commits: p, gapAfter: i === parts.length - 1 ? s.gapAfter : false, releaseAfter: i === parts.length - 1 ? s.releaseAfter : null }));
  }
  let minSize = Math.max(3, Math.floor(n / 40));
  let merged = mergeSmall(expanded, minSize);
  while (merged.length > 14 && minSize < n) {
    minSize = Math.ceil(minSize * 1.6);
    merged = mergeSmall(merged, minSize);
  }

  // 5. Describe chapters
  const seenAuthors = new Set<string>();
  const usedTitles = new Set<string>();
  const chapters: Chapter[] = merged.map((seg, index) => describeChapter(seg, index, d, tags, seenAuthors, now, merged.length, usedTitles));
  const interludes: Interlude[] = [];
  merged.forEach((seg, i) => {
    if (seg.gapAfter && merged[i + 1]) {
      const start = seg.commits[seg.commits.length - 1].time;
      const end = merged[i + 1].commits[0].time;
      interludes.push({ afterChapter: i, start, end, days: Math.round((end - start) / DAY) });
    }
  });

  const milestones = buildMilestones(analysis, d, chapters, interludes, tags, partial);
  const span = commits[commits.length - 1].time - commits[0].time;
  const intro = [
    `${partial ? "In the analyzed history" : "Across its full history"}, ${analysis.repo.fullName} has ${pluralize(n, "commit")} from ${pluralize(d.authors.length, "author")} over ${formatDuration(span)}.`,
    `The story is told in ${pluralize(chapters.length, "chapter")}${interludes.length ? `, separated by ${pluralize(interludes.length, "quiet period")}` : ""}.`,
    partial ? `Only the ${pluralize(n, "most recent commit")} were fetched, so the earliest chapter is not the true beginning.` : "",
  ]
    .filter(Boolean)
    .join(" ");

  return { chapters, interludes, milestones, recent, inactivityThresholdDays: Math.round(threshold / DAY), partial, intro };
}

function mergeSmall(segs: Segment[], minSize: number): Segment[] {
  const out: Segment[] = [];
  for (const s of segs) {
    const prev = out[out.length - 1];
    if (prev && !prev.gapAfter && (s.commits.length < minSize || prev.commits.length < minSize)) {
      out[out.length - 1] = { commits: [...prev.commits, ...s.commits], gapAfter: s.gapAfter, releaseAfter: s.releaseAfter ?? prev.releaseAfter };
    } else {
      out.push({ ...s });
    }
  }
  return out;
}

function describeChapter(
  seg: Segment,
  index: number,
  d: Derived,
  tags: { name: string; time: number; release: boolean }[],
  seenAuthors: Set<string>,
  now: number,
  total: number,
  usedTitles: Set<string>,
): Chapter {
  const cs = seg.commits;
  const start = cs[0].time;
  const end = cs[cs.length - 1].time;
  const categories: Partial<Record<Category, number>> = {};
  const authorCounts = new Map<string, { key: string; display: string; avatar: string | null; commits: number }>();
  const newAuthors: string[] = [];
  const areaCounts = new Map<string, number>();
  const scopeCounts = new Map<string, number>();
  let keywordClassified = 0;
  let adds = 0;
  let dels = 0;
  let statsKnown = 0;

  for (const c of cs) {
    categories[c.category] = (categories[c.category] ?? 0) + 1;
    if (c.categorySource === "keyword") keywordClassified++;
    const a = authorCounts.get(c.authorKey) ?? { key: c.authorKey, display: c.authorDisplay, avatar: c.authorAvatar, commits: 0 };
    a.commits++;
    authorCounts.set(c.authorKey, a);
    if (!seenAuthors.has(c.authorKey)) {
      seenAuthors.add(c.authorKey);
      if (index > 0) newAuthors.push(c.authorDisplay);
    }
    if (c.files) {
      const areas = new Set(c.files.map((f) => areaOf(f.filename)));
      for (const ar of areas) areaCounts.set(ar, (areaCounts.get(ar) ?? 0) + 1);
    }
    if (c.scopeLabel) scopeCounts.set(c.scopeLabel, (scopeCounts.get(c.scopeLabel) ?? 0) + 1);
    if (c.additions !== undefined) {
      adds += c.additions;
      dels += c.deletions ?? 0;
      statsKnown++;
    }
  }

  const areas =
    areaCounts.size > 0
      ? [...areaCounts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 4).map(([name, count]) => ({ name, count, source: "files" as const }))
      : [...scopeCounts.entries()].filter(([, c]) => c >= 2).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 4).map(([name, count]) => ({ name, count, source: "scopes" as const }));
  const keywords = topKeywords(cs.filter((c) => c.category !== "merge").map((c) => c.subject), 5).map((k) => k.word);
  const releases = tags.filter((t) => t.time >= start && t.time <= end + (seg.releaseAfter ? 60 * DAY : 0) && (t.time <= end || t.name === seg.releaseAfter));

  const { theme: rawTheme } = themeOf(categories, cs.length);
  const theme: ChapterTheme = index === 0 ? "origin" : rawTheme;
  const releaseName = seg.releaseAfter;
  const candidates = topicCandidates(areas, keywords, theme);
  let title = titleFor(theme, candidates[0] ?? null, index, releaseName);
  for (const cand of candidates) {
    const t = titleFor(theme, cand, index, releaseName);
    if (!usedTitles.has(t)) {
      title = t;
      break;
    }
  }
  if (usedTitles.has(title)) title = `${title} (part ${[...usedTitles].filter((u) => u.startsWith(title)).length + 1})`;
  usedTitles.add(title);

  // Evidence: first commit, notable PR merges, breaking changes, largest change.
  const evidence: StoryEvidence[] = [];
  const pushEv = (c: EnrichedCommit, reason: string) => {
    const pr = c.category === "merge" ? pullRequestOf(c.message) : null;
    const subject = pr?.title ? `PR #${pr.number}: ${pr.title}` : c.subject;
    if (!evidence.some((e) => e.sha === c.sha)) evidence.push({ sha: c.sha, subject, htmlUrl: c.htmlUrl, reason });
  };
  pushEv(cs[0], index === 0 ? "Earliest commit in this chapter" : "Opens the chapter");
  cs.filter((c) => c.breaking).slice(0, 2).forEach((c) => pushEv(c, "Marked as a breaking change"));
  const prs = cs.filter((c) => c.category === "merge" && pullRequestOf(c.message));
  prs.slice(-2).forEach((c) => pushEv(c, `Merged pull request #${pullRequestOf(c.message)!.number}`));
  const largest = cs.filter((c) => c.additions !== undefined && c.parents.length <= 1).sort((a, b) => (b.additions! + b.deletions!) - (a.additions! + a.deletions!))[0];
  if (largest) pushEv(largest, `Largest change (+${largest.additions!.toLocaleString()} / -${largest.deletions!.toLocaleString()})`);
  const featureCommits = cs.filter((c) => c.category === "feature");
  if (featureCommits.length) pushEv(featureCommits[featureCommits.length - 1], "Feature work (classified from message)");
  if (cs.length > 1) pushEv(cs[cs.length - 1], "Closes the chapter");

  // Summary sentences
  const authors = [...authorCounts.values()].sort((a, b) => b.commits - a.commits || a.display.localeCompare(b.display));
  const summary: string[] = [];
  summary.push(
    `${fmtMonth(start)}${monthKey(start) !== monthKey(end) ? ` to ${fmtMonth(end)}` : ""}: ${pluralize(cs.length, "commit")} by ${pluralize(authors.length, "author")} over ${formatDuration(Math.max(DAY, end - start))}.`,
  );
  const work = cs.length - (categories.merge ?? 0);
  if (work > 0) {
    const ranked = (Object.entries(categories) as [Category, number][])
      .filter(([cat]) => cat !== "merge" && cat !== "other")
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([cat, count]) => `${Math.round((count / work) * 100)}% ${CATEGORY_LABEL[cat].toLowerCase()}`);
    if (ranked.length) summary.push(`By commit message: ${humanList(ranked)}.`);
  }
  if (areas.length) summary.push(`Most changes touched ${humanList(areas.map((a) => prettyArea(a.name)))}${areas[0].source === "scopes" ? " (from commit scopes)" : ""}.`);
  else if (keywords.length) summary.push(`Recurring words in commit messages: ${humanList(keywords.map((k) => `"${k}"`), 4)}.`);
  if (statsKnown > 0) summary.push(`Lines changed: +${adds.toLocaleString()} / -${dels.toLocaleString()}${statsKnown < cs.length ? ` across ${statsKnown} commits with statistics` : ""}.`);
  if (prs.length) summary.push(`${pluralize(prs.length, "pull request")} merged.`);
  if (newAuthors.length) summary.push(`New contributors: ${humanList(newAuthors, 4)}.`);
  if (releases.length) summary.push(`Released: ${humanList(releases.map((r) => r.name), 4)}.`);

  return {
    index,
    id: `chapter-${index + 1}`,
    title,
    theme,
    themeInferred: theme !== "origin" && theme !== "mixed",
    start,
    end,
    commitCount: cs.length,
    authors,
    newAuthors,
    categories,
    keywordShare: cs.length ? keywordClassified / cs.length : 0,
    areas,
    keywords,
    releases: releases.map((r) => ({ name: r.name, time: r.time, release: r.release })),
    evidence: evidence.slice(0, 6),
    summary,
    isRecent: index === total - 1 && now - end < 90 * DAY,
    additions: statsKnown ? adds : null,
    deletions: statsKnown ? dels : null,
  };
}

function semverMajor(name: string): number | null {
  const m = /^v?(\d+)\.(\d+)(?:\.(\d+))?/.exec(name);
  return m ? Number(m[1]) : null;
}

function buildMilestones(
  analysis: Analysis,
  d: Derived,
  chapters: Chapter[],
  interludes: Interlude[],
  tags: { name: string; time: number; sha: string | null; release: boolean }[],
  partial: boolean,
): Milestone[] {
  const ms: Milestone[] = [];
  const commits = d.chronological;
  const first = commits[0];
  const created = Date.parse(analysis.repo.createdAt);

  if (first) {
    ms.push({
      id: "origin",
      kind: "origin",
      time: first.time,
      title: partial ? "Earliest analyzed commit" : "First commit",
      detail: `${first.subject || "(no message)"} by ${first.authorDisplay}`,
      inferred: false,
      sha: first.sha,
      url: first.htmlUrl,
    });
  }
  if (Number.isFinite(created)) {
    ms.push({ id: "created", kind: "created", time: created, title: "Repository created on GitHub", detail: "GitHub's creation date can differ from the first commit when history was imported.", inferred: false });
  }

  let prevMajor: number | null = null;
  const releaseTags = tags.filter((t) => t.release);
  const shown = releaseTags.length > 0 ? releaseTags : tags;
  shown.forEach((t, i) => {
    const major = semverMajor(t.name);
    const isMajor = major !== null && prevMajor !== null && major > prevMajor;
    if (i === 0 || isMajor || i === shown.length - 1 || shown.length <= 12) {
      ms.push({
        id: `tag-${t.name}`,
        kind: isMajor ? "major-release" : "release",
        time: t.time,
        title: i === 0 ? `First ${t.release ? "release" : "tag"}: ${t.name}` : isMajor ? `Major version ${t.name}` : `${t.release ? "Release" : "Tag"} ${t.name}`,
        detail: t.release ? "Published GitHub release" : "Git tag (date of the tagged commit)",
        inferred: false,
        url: t.release ? analysis.releases.find((r) => r.tagName === t.name)?.htmlUrl : undefined,
      });
    }
    if (major !== null) prevMajor = major;
  });

  const firstPr = commits.find((c) => c.category === "merge" && pullRequestOf(c.message));
  if (firstPr) {
    const pr = pullRequestOf(firstPr.message)!;
    ms.push({ id: "first-pr", kind: "merge", time: firstPr.time, title: `First merged pull request${partial ? " in analyzed history" : ""}`, detail: `#${pr.number}${pr.title ? `: ${pr.title}` : ""}`, inferred: false, sha: firstPr.sha, url: firstPr.htmlUrl });
  }

  const seen = new Set<string>();
  const authorMarks = new Set([2, 5, 10, 25, 50, 100, 250]);
  const commitMarks = new Set([100, 500, 1000, 2500, 5000, 10000]);
  commits.forEach((c, i) => {
    if (!seen.has(c.authorKey)) {
      seen.add(c.authorKey);
      if (authorMarks.has(seen.size)) {
        ms.push({ id: `authors-${seen.size}`, kind: "contributors", time: c.time, title: `${seen.size} contributors`, detail: `${c.authorDisplay} became contributor #${seen.size}${partial ? " in the analyzed history" : ""}.`, inferred: false, sha: c.sha, url: c.htmlUrl });
      }
    }
    if (!partial && commitMarks.has(i + 1)) {
      ms.push({ id: `commits-${i + 1}`, kind: "commits", time: c.time, title: `Commit #${(i + 1).toLocaleString()}`, detail: c.subject, inferred: false, sha: c.sha, url: c.htmlUrl });
    }
  });

  const peak = [...d.months].sort((a, b) => b.commits - a.commits || a.month.localeCompare(b.month))[0];
  if (peak && peak.commits > 0 && d.months.length > 2) {
    ms.push({ id: "peak", kind: "peak", time: Date.parse(`${peak.month}-15T00:00:00Z`), title: "Busiest month", detail: `${pluralize(peak.commits, "commit")} by ${pluralize(peak.authors, "author")}.`, inferred: false });
  }

  const largest = commits.filter((c) => c.additions !== undefined && c.parents.length <= 1).sort((a, b) => (b.additions! + b.deletions!) - (a.additions! + a.deletions!))[0];
  if (largest && largest.additions! + largest.deletions! > 0) {
    ms.push({ id: "largest", kind: "largest", time: largest.time, title: "Largest single commit", detail: `${largest.subject} (+${largest.additions!.toLocaleString()} / -${largest.deletions!.toLocaleString()})`, inferred: false, sha: largest.sha, url: largest.htmlUrl });
  }

  for (const it of interludes) {
    ms.push({ id: `quiet-${it.start}`, kind: "inactive", time: it.start, title: `${pluralize(it.days, "day")} without commits`, detail: "No commits on the default branch during this time.", inferred: false });
  }
  for (const ch of chapters) {
    if (ch.theme === "refactor") ms.push({ id: `refactor-${ch.id}`, kind: "refactor", time: ch.start, title: "Refactoring period", detail: `${ch.title}. Inferred from commit messages.`, inferred: true });
    if (ch.theme === "fix") ms.push({ id: `fix-${ch.id}`, kind: "stabilization", time: ch.start, title: "Bug-fixing period", detail: `${ch.title}. Inferred from commit messages.`, inferred: true });
  }

  const last = commits[commits.length - 1];
  if (last && last !== first) {
    ms.push({ id: "latest", kind: "latest", time: last.time, title: "Latest commit", detail: `${last.subject} by ${last.authorDisplay}`, inferred: false, sha: last.sha, url: last.htmlUrl });
  }
  return ms.sort((a, b) => a.time - b.time || a.id.localeCompare(b.id));
}

export function recentActivity(d: Derived, now = Date.now()): RecentActivity {
  const main = d.main;
  const last30 = main.filter((c) => now - c.time <= 30 * DAY).length;
  const r90 = main.filter((c) => now - c.time <= 90 * DAY);
  const previous90 = main.filter((c) => now - c.time > 90 * DAY && now - c.time <= 180 * DAY).length;
  const cats = new Map<Category, number>();
  for (const c of r90) if (c.category !== "merge") cats.set(c.category, (cats.get(c.category) ?? 0) + 1);
  const topCategories = [...cats.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([category, count]) => ({ category, count }));
  const authors90 = new Set(r90.map((c) => c.authorKey)).size;
  const lastCommit = d.last?.time ?? null;
  const trend: RecentActivity["trend"] = r90.length === 0 && previous90 === 0 ? "none" : r90.length > previous90 * 1.25 ? "up" : r90.length < previous90 * 0.75 ? "down" : "flat";
  let summary: string;
  if (!lastCommit) summary = "No commits found.";
  else if (r90.length === 0) summary = `No commits in the last 90 days. The latest commit was ${formatDuration(now - lastCommit)} ago.`;
  else {
    summary = `${pluralize(r90.length, "commit")} from ${pluralize(authors90, "author")} in the last 90 days${previous90 ? ` (${previous90} in the 90 days before)` : ""}.`;
    if (topCategories.length) summary += ` Mostly ${humanList(topCategories.map((t) => CATEGORY_LABEL[t.category].toLowerCase()))}, by commit message.`;
  }
  return { last30, last90: r90.length, previous90, authors90, lastCommit, topCategories, trend, summary };
}
