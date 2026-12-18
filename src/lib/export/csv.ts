import type { Analysis } from "@/lib/types";
import { derive } from "@/lib/analysis/derive";
import { CATEGORY_LABEL } from "@/lib/analysis/categorize";

/**
 * CSV with formula-injection protection: cells that a spreadsheet would treat
 * as a formula (=, +, -, @, tab, CR) are prefixed with a single quote.
 */
export function csvCell(v: unknown): string {
  if (v === null || v === undefined) return "";
  let s = String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  if (/[",\n\r]/.test(s)) s = `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function toCsv(header: string[], rows: unknown[][]): string {
  return [header, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

export function commitsCsv(a: Analysis): string {
  const d = derive(a);
  return toCsv(
    ["sha", "date", "author", "login", "subject", "category", "category_source", "on_default_branch", "parents", "additions", "deletions", "changed_files", "url"],
    d.all.map((c) => [c.sha, c.date, c.authorName, c.authorLogin ?? "", c.subject, CATEGORY_LABEL[c.category], c.categorySource, c.onDefault ? "yes" : "no", c.parents.join(" "), c.additions ?? "", c.deletions ?? "", c.changedFiles ?? "", c.htmlUrl]),
  );
}

export function contributorsCsv(a: Analysis): string {
  const d = derive(a);
  const reported = new Map(a.contributors.map((c) => [c.login.toLowerCase(), c.contributions]));
  return toCsv(
    ["author", "login", "analyzed_commits", "github_reported_contributions", "first_commit", "latest_commit", "additions", "deletions"],
    d.authors.map((x) => [x.name, x.login ?? "", x.commits, x.login ? (reported.get(x.login.toLowerCase()) ?? "") : "", new Date(x.first).toISOString(), new Date(x.last).toISOString(), d.hasLineStats ? x.additions : "", d.hasLineStats ? x.deletions : ""]),
  );
}

export function monthlyCsv(a: Analysis): string {
  const d = derive(a);
  return toCsv(["month", "commits", "authors", "additions", "deletions"], d.months.map((m) => [m.month, m.commits, m.authors, d.hasLineStats ? m.additions : "", d.hasLineStats ? m.deletions : ""]));
}
