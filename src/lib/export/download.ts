"use client";

import type { Analysis } from "@/lib/types";
import { buildStory } from "@/lib/analysis/story";
import { healthChecks } from "@/lib/analysis/health";
import { commitsCsv, contributorsCsv, monthlyCsv } from "./csv";

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function baseName(a: Analysis): string {
  return `gitstory-${a.repo.owner}-${a.repo.name}`.replace(/[^A-Za-z0-9._-]+/g, "-");
}

export function exportJson(a: Analysis) {
  const payload = {
    generator: "GitStory",
    exportedAt: new Date().toISOString(),
    note: a.scope === "demo" ? "Fictional demo data." : "Raw data fetched from the GitHub API plus GitStory's deterministic analysis.",
    analysis: a,
    derived: { story: buildStory(a), health: healthChecks(a) },
  };
  downloadBlob(new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" }), `${baseName(a)}.json`);
}

export function exportCsv(a: Analysis, kind: "commits" | "contributors" | "monthly") {
  const text = kind === "commits" ? commitsCsv(a) : kind === "contributors" ? contributorsCsv(a) : monthlyCsv(a);
  downloadBlob(new Blob([text], { type: "text/csv;charset=utf-8" }), `${baseName(a)}-${kind}.csv`);
}

export async function exportPdf(a: Analysis) {
  const { buildPdf } = await import("./pdf");
  const doc = await buildPdf(a);
  doc.save(`${baseName(a)}-story.pdf`);
}
