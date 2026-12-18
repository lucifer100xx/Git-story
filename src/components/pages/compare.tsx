"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle, ArrowLeftRight, Info, Loader2, X } from "lucide-react";
import { PageHeader } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input, Label, NativeSelect } from "@/components/ui/input";
import { Progress } from "@/components/ui/misc";
import { ChartCard, SERIES } from "@/components/charts/chart-card";
import { LinesMonthly } from "@/components/charts/lazy";
import { useSession } from "@/components/session";
import { analyzeRepository, type Progress as ProgressInfo } from "@/lib/analyzer/run";
import { ApiError, describeError } from "@/lib/analyzer/api";
import { compareRepos, type CompareWindow, type RepoWindowMetrics } from "@/lib/analysis/compare";
import { buildDemoAnalysis } from "@/lib/demo/demo-data";
import { getCachedAnalysis, putAnalysis, recordHistory } from "@/lib/storage/db";
import { getSettings } from "@/lib/storage/settings";
import { compact, fmtDate, monthLabel, num, pct } from "@/lib/format";
import type { Analysis } from "@/lib/types";
import { DEMO_OWNER, DEMO_REPO, isDemo, parseRepoInput as parseGitHub, type RepoRef } from "@/lib/validation/repo";

/** GitHub inputs plus the reserved demo slug, which is not a valid GitHub owner. */
function parseRepoInput(raw: string): RepoRef | null {
  if (raw.trim().toLowerCase() === `${DEMO_OWNER}/${DEMO_REPO}`) return { owner: DEMO_OWNER, repo: DEMO_REPO };
  return parseGitHub(raw);
}

type Slot = { status: "empty" } | { status: "loading"; progress: ProgressInfo | null } | { status: "ready"; analysis: Analysis; cachedAt: number | null } | { status: "error"; message: string };

/** Loads one side of the comparison: demo, then local cache, then a fresh analysis. */
function useRepoSlot(ref: RepoRef | null) {
  const { session, loading: sessionLoading } = useSession();
  // Each loaded result is tagged with the repo it belongs to, so a stale result
  // never shows for a newly entered repository.
  const [state, setState] = React.useState<{ key: string; slot: Slot } | null>(null);
  const ctrl = React.useRef<AbortController | null>(null);
  const owner = ref?.owner ?? "";
  const name = ref?.repo ?? "";
  const key = ref ? `${owner}/${name}`.toLowerCase() : "";
  const demo = ref ? isDemo(owner, name) : false;
  const demoAnalysis = React.useMemo(() => (demo ? buildDemoAnalysis() : null), [demo]);
  const userId = session?.user?.id;

  React.useEffect(() => {
    if (!key || demo || sessionLoading) return;
    const ac = new AbortController();
    ctrl.current = ac;
    const put = (slot: Slot) => {
      if (!ac.signal.aborted) setState({ key, slot });
    };
    (async () => {
      const cached = await getCachedAnalysis(owner, name).catch(() => null);
      if (cached) return put({ status: "ready", analysis: cached.analysis, cachedAt: cached.savedAt });
      const s = getSettings();
      const a = await analyzeRepository(owner, name, { maxCommits: s.maxCommits, fileDetailCount: 0, branchLimit: 0, tryGraphQL: false }, ac.signal, (p) => put({ status: "loading", progress: p }));
      put({ status: "ready", analysis: a, cachedAt: null });
      await putAnalysis(a, { allowPrivate: s.cachePrivate }).catch(() => false);
      await recordHistory(a).catch(() => undefined);
    })().catch((err) => {
      if (ac.signal.aborted || (err instanceof ApiError && err.code === "aborted")) return;
      put({ status: "error", message: describeError(err).message });
    });
    return () => ac.abort();
  }, [key, owner, name, demo, sessionLoading, userId]);

  const cancel = () => {
    ctrl.current?.abort();
    setState({ key, slot: { status: "error", message: "Analysis cancelled." } });
  };
  const slot: Slot = !key ? { status: "empty" } : demoAnalysis ? { status: "ready", analysis: demoAnalysis, cachedAt: null } : state?.key === key ? state.slot : { status: "loading", progress: null };
  return { slot, cancel };
}

function SlotStatus({ label, slot, onCancel }: { label: string; slot: Slot; onCancel: () => void }) {
  if (slot.status === "loading")
    return (
      <div className="space-y-2 rounded-xl border border-border bg-card p-4" role="status">
        <div className="flex items-center gap-2 text-sm">
          <Loader2 className="size-4 animate-spin text-primary" />
          <span className="flex-1">
            Analyzing {label}
            {slot.progress ? ` · ${slot.progress.phase}` : ""}
          </span>
          <Button size="sm" variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        </div>
        <Progress value={(slot.progress?.value ?? 0) * 100} aria-label={`Progress for ${label}`} />
      </div>
    );
  if (slot.status === "error")
    return (
      <div className="flex items-start gap-2 rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm" role="alert">
        <AlertTriangle className="mt-0.5 size-4 shrink-0 text-destructive" />
        <span>
          <strong className="font-medium">{label}:</strong> {slot.message}
        </span>
      </div>
    );
  return null;
}

const ROWS: { label: string; get: (m: RepoWindowMetrics) => string; hint?: string }[] = [
  { label: "Repository age", get: (m) => `${num(Math.round(m.ageDays / 36.5) / 10)} years` },
  { label: "Stars", get: (m) => compact(m.stars), hint: "Current total, not limited to the window." },
  { label: "Forks", get: (m) => compact(m.forks), hint: "Current total, not limited to the window." },
  { label: "Commits in window", get: (m) => `${m.lowerBound ? "≥ " : ""}${num(m.commits)}` },
  { label: "Commits per month", get: (m) => `${m.lowerBound ? "≥ " : ""}${num(m.commitsPerMonth)}` },
  { label: "Active months", get: (m) => num(m.activeMonths) },
  { label: "Commit authors in window", get: (m) => `${m.lowerBound ? "≥ " : ""}${num(m.authors)}` },
  { label: "Releases in window", get: (m) => num(m.releases) },
  { label: "Releases per year", get: (m) => (m.releasesPerYear === null ? "—" : num(m.releasesPerYear)) },
  { label: "Top languages", get: (m) => m.topLanguages.map((l) => `${l.name} ${pct(l.share)}`).join(", ") || "—" },
];

export function ComparePage() {
  const router = useRouter();
  const params = useSearchParams();
  const refA = parseRepoInput(params.get("a") ?? "");
  const refB = parseRepoInput(params.get("b") ?? "");
  const [inA, setInA] = React.useState(params.get("a") ?? "");
  const [inB, setInB] = React.useState(params.get("b") ?? "");
  const [win, setWin] = React.useState<CompareWindow>("last12");
  const [formError, setFormError] = React.useState<string | null>(null);
  const A = useRepoSlot(refA);
  const B = useRepoSlot(refB);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const a = parseRepoInput(inA);
    const b = parseRepoInput(inB);
    if (!a || !b) {
      setFormError(`Enter two GitHub repositories as owner/name or a github.com URL.${!a ? " The first one isn't valid." : ""}${!b ? " The second one isn't valid." : ""}`);
      return;
    }
    setFormError(null);
    router.replace(`/compare?a=${encodeURIComponent(`${a.owner}/${a.repo}`)}&b=${encodeURIComponent(`${b.owner}/${b.repo}`)}`);
  };

  const swap = () => {
    setInA(inB);
    setInB(inA);
    if (refA && refB) router.replace(`/compare?a=${encodeURIComponent(`${refB.owner}/${refB.repo}`)}&b=${encodeURIComponent(`${refA.owner}/${refA.repo}`)}`);
  };

  const ready = A.slot.status === "ready" && B.slot.status === "ready";
  const cmp = React.useMemo(() => (A.slot.status === "ready" && B.slot.status === "ready" ? compareRepos(A.slot.analysis, B.slot.analysis, win) : null), [A.slot, B.slot, win]);

  const analyses = A.slot.status === "ready" && B.slot.status === "ready" ? [A.slot.analysis, B.slot.analysis] : null;

  return (
    <div className="mx-auto w-full max-w-[1200px] px-4 py-8 sm:px-8">
      <PageHeader eyebrow="Compare" title="Two repositories, one date range" description="Activity metrics are counted over the same window for both sides. Stars and forks are current totals." />
      <form onSubmit={submit} className="mb-6 grid items-end gap-3 rounded-2xl border border-border bg-card p-4 shadow-soft md:grid-cols-[1fr_auto_1fr_auto]" noValidate>
        <div className="space-y-1.5">
          <Label htmlFor="cmp-a">First repository</Label>
          <Input id="cmp-a" value={inA} onChange={(e) => setInA(e.target.value)} placeholder="owner/name or GitHub URL" spellCheck={false} autoComplete="off" />
        </div>
        <Button type="button" variant="ghost" size="icon" onClick={swap} aria-label="Swap repositories" className="justify-self-center">
          <ArrowLeftRight />
        </Button>
        <div className="space-y-1.5">
          <Label htmlFor="cmp-b">Second repository</Label>
          <Input id="cmp-b" value={inB} onChange={(e) => setInB(e.target.value)} placeholder="owner/name or GitHub URL" spellCheck={false} autoComplete="off" />
        </div>
        <Button type="submit">Compare</Button>
        {formError && (
          <p className="text-sm text-destructive md:col-span-4" role="alert">
            {formError}
          </p>
        )}
      </form>

      {!refA && !refB && (
        <p className="text-sm text-muted-foreground">
          Try <Link className="text-primary underline-offset-4 hover:underline" href="/compare?a=_demo/aurora-notes&b=sindresorhus/is-plain-obj">the demo against a real repository</Link>. Repositories you have already analyzed load from the local cache.
        </p>
      )}

      <div className="grid gap-3 md:grid-cols-2">
        <SlotStatus label={refA ? `${refA.owner}/${refA.repo}` : "First repository"} slot={A.slot} onCancel={A.cancel} />
        <SlotStatus label={refB ? `${refB.owner}/${refB.repo}` : "Second repository"} slot={B.slot} onCancel={B.cancel} />
      </div>

      {ready && cmp && A.slot.status === "ready" && B.slot.status === "ready" && (
        <div className="mt-2 space-y-6">
          <div className="flex flex-wrap items-center gap-3">
            <Label htmlFor="cmp-window">Date range</Label>
            <NativeSelect id="cmp-window" value={win} onChange={(e) => setWin(e.target.value as CompareWindow)} className="w-auto">
              <option value="last12">Last 12 months</option>
              <option value="last36">Last 3 years</option>
              <option value="overlap">Overlapping analyzed history</option>
              <option value="all">All analyzed history</option>
            </NativeSelect>
            <span className="text-sm text-muted-foreground">
              {cmp.window.label}: {fmtDate(cmp.window.from)} – {fmtDate(cmp.window.to)}
            </span>
          </div>

          <Card>
            <CardContent className="overflow-x-auto p-0">
              <table className="w-full min-w-[560px] text-sm">
                <caption className="sr-only">Comparison of {cmp.a.fullName} and {cmp.b.fullName}</caption>
                <thead>
                  <tr className="border-b border-border text-left">
                    <th scope="col" className="w-1/3 px-5 py-3 font-medium text-muted-foreground">
                      Metric
                    </th>
                    {[cmp.a, cmp.b].map((m, i) => (
                      <th key={i} scope="col" className="px-5 py-3 font-serif text-base font-semibold">
                        <span className="mr-2 inline-block size-2.5 rounded-full align-middle" style={{ background: SERIES[i] }} aria-hidden />
                        {m.fullName}
                        {analyses?.[i].scope === "demo" && <span className="ml-2 rounded bg-warning-soft px-1.5 py-0.5 font-sans text-[11px] font-medium text-warning">demo data</span>}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {ROWS.map((r) => (
                    <tr key={r.label} className="border-b border-border last:border-0">
                      <th scope="row" className="px-5 py-2.5 text-left font-normal text-muted-foreground">
                        {r.label}
                        {r.hint && <span className="block text-[11px]">{r.hint}</span>}
                      </th>
                      <td className="px-5 py-2.5 tabular-nums">{r.get(cmp.a)}</td>
                      <td className="px-5 py-2.5 tabular-nums">{r.get(cmp.b)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>

          <ChartCard
            title="Commits per month"
            description={`Default-branch commits, ${cmp.window.label.toLowerCase()}`}
            height={280}
            table={{ columns: ["Month", cmp.a.fullName, cmp.b.fullName], rows: cmp.series.map((s) => [monthLabel(s.month), s.a, s.b]) }}
            footer={
              <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
                {[cmp.a, cmp.b].map((m, i) => (
                  <span key={i} className="inline-flex items-center gap-1.5">
                    <span className="h-0.5 w-4 rounded" style={{ background: SERIES[i] }} /> {m.fullName}
                  </span>
                ))}
              </div>
            }
          >
            <LinesMonthly data={cmp.series} series={[{ key: "a", name: cmp.a.fullName }, { key: "b", name: cmp.b.fullName }]} />
          </ChartCard>

          <section aria-labelledby="limits" className="rounded-2xl border border-border bg-subtle p-5">
            <h2 id="limits" className="mb-2 flex items-center gap-2 font-serif text-lg font-semibold">
              <Info className="size-4 text-secondary" /> Data limitations
            </h2>
            <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
              {[...cmp.a.limitations.map((l) => `${cmp.a.fullName}: ${l}`), ...cmp.b.limitations.map((l) => `${cmp.b.fullName}: ${l}`)].map((l) => (
                <li key={l}>{l}</li>
              ))}
              <li>Commit and author counts cover the default branch only. Squash merges collapse many commits into one, so projects with different merge styles aren&apos;t directly comparable.</li>
              <li>None of these numbers measure code quality, security or how useful a project is.</li>
              {[A.slot, B.slot].map((s, i) => (s.status === "ready" && s.cachedAt ? <li key={i}>{s.analysis.repo.fullName} was loaded from your local cache (saved {fmtDate(s.cachedAt)}). Open its overview to refresh it.</li> : null))}
            </ul>
          </section>
        </div>
      )}
      {(refA || refB) && !ready && A.slot.status !== "loading" && B.slot.status !== "loading" && (A.slot.status === "empty" || B.slot.status === "empty") && (
        <p className="mt-4 flex items-center gap-2 text-sm text-muted-foreground">
          <X className="size-4" /> Add a second repository to compare.
        </p>
      )}
    </div>
  );
}
