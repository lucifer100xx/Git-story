import { jsPDF } from "jspdf";
import type { Analysis } from "@/lib/types";
import { derive } from "@/lib/analysis/derive";
import { buildStory } from "@/lib/analysis/story";
import { healthChecks } from "@/lib/analysis/health";
import { releaseJourney } from "@/lib/analysis/releases";

/**
 * Text-based PDF story report. Uses jsPDF's built-in fonts, which only cover
 * Latin-1: other characters are replaced (documented limitation).
 */

function latin1(s: string): string {
  return s
    .replace(/[\u2018\u2019\u201A\u2032]/g, "'")
    .replace(/[\u201C\u201D\u201E\u2033]/g, '"')
    .replace(/[\u2013\u2014\u2212]/g, "-")
    .replace(/\u2026/g, "...")
    .replace(/\u2192/g, "->")
    .replace(/[\u00A0\u2009\u202F]/g, " ")
    .replace(/[^\x20-\x7E\xA1-\xFF\n]/g, "?");
}

const fmt = (t: number | string) => new Date(t).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" });

export async function buildPdf(a: Analysis): Promise<jsPDF> {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const d = derive(a);
  const story = buildStory(a);
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 56;
  const width = W - M * 2;
  let y = M;

  const ensure = (h: number) => {
    if (y + h > H - M) {
      doc.addPage();
      y = M;
    }
  };
  const text = (s: string, size = 10, opts: { bold?: boolean; color?: [number, number, number]; font?: "helvetica" | "times"; gap?: number; indent?: number } = {}) => {
    doc.setFont(opts.font ?? "helvetica", opts.bold ? "bold" : "normal");
    doc.setFontSize(size);
    doc.setTextColor(...(opts.color ?? [36, 36, 36]));
    const lines = doc.splitTextToSize(latin1(s), width - (opts.indent ?? 0)) as string[];
    const lh = size * 1.35;
    for (const line of lines) {
      ensure(lh);
      doc.text(line, M + (opts.indent ?? 0), y + size);
      y += lh;
    }
    y += opts.gap ?? 4;
  };
  const heading = (s: string) => {
    ensure(48);
    y += 10;
    text(s, 16, { bold: true, font: "times", color: [197, 109, 69], gap: 2 });
    doc.setDrawColor(228, 223, 214);
    doc.line(M, y, W - M, y);
    y += 10;
  };
  const muted: [number, number, number] = [107, 102, 94];

  // Cover
  text("GitStory", 11, { bold: true, color: [197, 109, 69] });
  text(a.repo.fullName, 26, { bold: true, font: "times", gap: 2 });
  text("Every commit has a story.", 12, { font: "times", color: muted, gap: 10 });
  if (a.scope === "demo") text("DEMO DATA: this report describes a fictional, generated repository.", 10, { bold: true, color: [180, 67, 47] });
  if (a.repo.description) text(a.repo.description, 11, { gap: 8 });
  text(`Generated ${fmt(Date.now())} from data fetched ${fmt(a.fetchedAt)}.`, 9, { color: muted });
  text(
    a.coverage.complete
      ? `Complete history: ${a.coverage.commitsFetched.toLocaleString()} commits on ${a.repo.defaultBranch}.`
      : `PARTIAL history: ${a.coverage.commitsFetched.toLocaleString()}${a.coverage.totalCommits ? ` of ${a.coverage.totalCommits.toLocaleString()}` : ""} commits on ${a.repo.defaultBranch} were analyzed.`,
    9,
    { color: muted, gap: 8 },
  );

  heading("Overview");
  const langs = Object.entries(a.languages).sort((x, y) => y[1] - x[1]);
  const total = langs.reduce((s, [, v]) => s + v, 0) || 1;
  const rows: [string, string][] = [
    ["Stars / forks / open issues", `${a.repo.stars.toLocaleString()} / ${a.repo.forks.toLocaleString()} / ${a.repo.openIssues.toLocaleString()}`],
    ["Created on GitHub", fmt(a.repo.createdAt)],
    ["Analyzed commits", `${a.coverage.commitsFetched.toLocaleString()}${a.coverage.totalCommits ? ` (GitHub reports ${a.coverage.totalCommits.toLocaleString()})` : ""}`],
    ["Authors in analyzed history", String(d.authors.length)],
    ["Branches / tags / releases", `${a.branches.length} / ${a.tags.length} / ${a.releases.length}`],
    ["Languages", langs.slice(0, 5).map(([n, v]) => `${n} ${Math.round((v / total) * 100)}%`).join(", ") || "-"],
    ["License", a.repo.license ?? "-"],
  ];
  for (const [k, v] of rows) text(`${k}: ${v}`, 10, { gap: 1 });

  heading("The story");
  text(story.intro, 10.5, { font: "times", gap: 8 });
  story.chapters.forEach((ch, i) => {
    ensure(60);
    text(`Chapter ${i + 1}. ${ch.title}`, 12.5, { bold: true, font: "times", gap: 1 });
    text(`${fmt(ch.start)} - ${fmt(ch.end)} · ${ch.commitCount} commits${ch.themeInferred ? " · theme inferred from commit messages" : ""}`, 8.5, { color: muted, gap: 3 });
    for (const s of ch.summary) text(`- ${s}`, 9.5, { indent: 8, gap: 1 });
    const gap = story.interludes.find((it) => it.afterChapter === i);
    if (gap) text(`Quiet period: ${gap.days} days without commits.`, 9, { color: muted, indent: 8 });
    y += 6;
  });

  heading("Milestones");
  for (const m of story.milestones) text(`${fmt(m.time)}  ${m.title}${m.inferred ? " (inferred)" : ""} - ${m.detail}`, 9.5, { gap: 2 });

  heading("Contributors");
  text("Commit counts show how much history each person appears in. They are not a measure of skill, impact or productivity.", 8.5, { color: muted, gap: 6 });
  for (const au of d.authors.slice(0, 20)) text(`${au.display}: ${au.commits} commits, ${fmt(au.first)} - ${fmt(au.last)}`, 9.5, { gap: 1 });
  if (d.authors.length > 20) text(`and ${d.authors.length - 20} more`, 9, { color: muted });

  const journey = releaseJourney(a, d);
  if (journey.length) {
    heading("Releases");
    for (const r of [...journey].reverse().slice(0, 30)) {
      text(`${r.name}  ${fmt(r.time)}${r.daysSincePrevious !== null ? ` · ${r.daysSincePrevious} days after previous` : ""}${r.commitsSincePrevious !== null ? ` · ${r.commitsSincePrevious} commits${r.countExact ? "" : " (approx.)"}` : ""}${r.isRelease ? "" : " · tag"}`, 9.5, { gap: 1 });
    }
  }

  heading("Project signals");
  text("Rule-based checks of repository activity and configuration. They do not prove code quality, security or reliability.", 8.5, { color: muted, gap: 6 });
  for (const h of healthChecks(a, Date.now(), d)) {
    text(`${h.label}: ${h.value} [${h.status}]`, 10, { bold: true, gap: 1 });
    text(`${h.explanation} Limitation: ${h.limitation}`, 8.5, { color: muted, gap: 6 });
  }

  if (a.coverage.notes.length) {
    heading("Data limitations");
    for (const n of a.coverage.notes) text(`- ${n}`, 9, { gap: 1 });
  }

  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(150, 145, 138);
    doc.text(latin1(`GitStory · ${a.repo.fullName}`), M, H - 28);
    doc.text(`${i} / ${pages}`, W - M, H - 28, { align: "right" });
  }
  return doc;
}
