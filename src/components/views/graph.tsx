"use client";

import * as React from "react";
import { pluralize } from "@/lib/analysis/text";
import dynamic from "next/dynamic";
import type { Edge, Node } from "@xyflow/react";
import { GitBranchPlus, Layers, Loader2, Maximize2, Minimize2, Search, X } from "lucide-react";
import { useAnalysis, useRepo } from "@/components/repo/repo-provider";
import { CommitDetails } from "@/components/repo/commit-details";
import { CategoryBadge } from "./timeline";
import { Avatar, PageHeader } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Input, Label, NativeSelect } from "@/components/ui/input";
import { Switch, Skeleton } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";
import { derive } from "@/lib/analysis/derive";
import { clusterRows, layoutGraph } from "@/lib/analysis/graph";
import { describeError } from "@/lib/analyzer/api";
import { fmtDate, num } from "@/lib/format";
import { LANE, NODE, ROW, laneColor, type CommitNodeData, type EdgeData } from "@/components/graph/graph-canvas";

const GraphCanvas = dynamic(() => import("@/components/graph/graph-canvas"), { ssr: false, loading: () => <Skeleton className="h-full w-full" /> });

const PAGE = 300;

export function GraphView() {
  const a = useAnalysis();
  const { loadBranch, loadOlder, isDemo } = useRepo();
  const d = derive(a);
  const layout = React.useMemo(() => layoutGraph(d.all), [d.all]);
  const [visible, setVisible] = React.useState(PAGE);
  const [clustering, setClustering] = React.useState(d.all.length > 150);
  const [expanded, setExpanded] = React.useState<Set<string>>(new Set());
  const [selected, setSelected] = React.useState<string | null>(null);
  const [query, setQuery] = React.useState("");
  const [focus, setFocus] = React.useState<{ id: string; n: number } | null>(null);
  const [fullscreen, setFullscreen] = React.useState(false);
  const [busy, setBusy] = React.useState<string | null>(null);
  const [err, setErr] = React.useState<string | null>(null);
  const containerRef = React.useRef<HTMLDivElement>(null);

  const matches = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q.length < 2) return [];
    return d.all.filter((c) => c.sha.startsWith(q) || c.subject.toLowerCase().includes(q)).slice(0, 30);
  }, [query, d.all]);

  const pinned = React.useMemo(() => {
    const s = new Set<string>();
    for (const sha of d.tagsBySha.keys()) s.add(sha);
    for (const sha of d.branchesBySha.keys()) s.add(sha);
    if (selected) s.add(selected);
    for (const m of matches) s.add(m.sha);
    return s;
  }, [d, selected, matches]);

  const { nodes, edges, shownCommits, totalRows } = React.useMemo(() => {
    const limited = { ...layout, nodes: layout.nodes.slice(0, visible) };
    const rows = clustering ? clusterRows(limited, d.children, pinned, expanded) : limited.nodes.map((n, i) => ({ type: "commit" as const, id: n.sha, shas: [n.sha], lane: n.lane, displayRow: i }));
    const rowOf = new Map<string, { id: string; row: number }>();
    rows.forEach((r) => r.shas.forEach((s) => rowOf.set(s, { id: r.id, row: r.displayRow })));
    const matchSet = new Set(matches.map((m) => m.sha));
    const laneCount = layout.laneCount;
    const nodes: Node<CommitNodeData>[] = rows.map((r) => {
      if (r.type === "cluster") {
        const first = d.bySha.get(r.shas[0])!;
        const last = d.bySha.get(r.shas[r.shas.length - 1])!;
        return {
          id: r.id,
          type: "commit",
          position: { x: r.lane * LANE - NODE / 2, y: r.displayRow * ROW - NODE / 2 },
          data: { kind: "cluster", lane: r.lane, laneCount, label: `${r.shas.length} linear commits, click to expand`, sub: `${fmtDate(last.time)} – ${fmtDate(first.time)}`, isMerge: false, truncated: false, tags: [], branches: [], count: r.shas.length, highlighted: false, selected: false },
        };
      }
      const c = d.bySha.get(r.id)!;
      const gn = layout.byId.get(r.id)!;
      return {
        id: r.id,
        type: "commit",
        position: { x: r.lane * LANE - NODE / 2, y: r.displayRow * ROW - NODE / 2 },
        data: {
          kind: "commit",
          lane: r.lane,
          laneCount,
          label: c.subject || "(no message)",
          sub: `${c.sha.slice(0, 7)} · ${c.authorDisplay} · ${fmtDate(c.time)}`,
          isMerge: gn.isMerge,
          truncated: gn.truncated,
          tags: d.tagsBySha.get(c.sha) ?? [],
          branches: d.branchesBySha.get(c.sha) ?? [],
          highlighted: matchSet.has(c.sha),
          selected: selected === c.sha,
        },
      };
    });
    const edges: Edge<EdgeData>[] = [];
    const seen = new Set<string>();
    for (const e of layout.edges) {
      const s = rowOf.get(e.from);
      const t = rowOf.get(e.to);
      if (!s || !t || s.id === t.id) continue;
      const id = `${s.id}->${t.id}`;
      if (seen.has(id)) continue;
      seen.add(id);
      edges.push({ id, source: s.id, target: t.id, type: "git", data: { kind: e.fromLane === e.toLane ? "straight" : e.merge ? "merge" : "fork", color: laneColor(e.merge ? e.toLane : e.fromLane) } });
    }
    return { nodes, edges, shownCommits: limited.nodes.length, totalRows: rows.length };
  }, [layout, visible, clustering, d, pinned, expanded, matches, selected]);

  React.useEffect(() => {
    const onFs = () => setFullscreen(document.fullscreenElement === containerRef.current);
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  const toggleFullscreen = async () => {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await containerRef.current?.requestFullscreen?.();
  };

  const select = (id: string) => {
    if (id.startsWith("cluster:")) {
      setExpanded((s) => new Set(s).add(id));
      return;
    }
    setSelected(id);
  };

  const goTo = (sha: string) => {
    const idx = layout.nodes.findIndex((n) => n.sha === sha);
    if (idx >= visible) setVisible(Math.ceil((idx + 1) / PAGE) * PAGE);
    setSelected(sha);
    setFocus((f) => ({ id: sha, n: (f?.n ?? 0) + 1 }));
  };

  const unloaded = a.branches.filter((b) => b.name !== a.repo.defaultBranch && !a.coverage.branchesLoaded.includes(b.name) && !d.bySha.has(b.sha));
  const run = async (label: string, fn: () => Promise<void>) => {
    setBusy(label);
    setErr(null);
    try {
      await fn();
    } catch (e) {
      setErr(describeError(e).message);
    } finally {
      setBusy(null);
    }
  };

  const sel = selected ? d.bySha.get(selected) : null;

  return (
    <div>
      <PageHeader
        eyebrow="Branch graph"
        title="Commit graph"
        description="Every line is a real parent link from Git. Commits outside the fetched history end in a dashed stub instead of an invented connection."
      />
      <div className="mb-3 flex flex-wrap items-end gap-3">
        <div className="relative w-full max-w-sm">
          <Label htmlFor="g-search" className="mb-1 block text-xs text-muted-foreground">
            Find a commit
          </Label>
          <Search className="absolute bottom-2.5 left-2.5 size-4 text-muted-foreground" />
          <Input id="g-search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="SHA or message" className="pl-8" role="combobox" aria-expanded={matches.length > 0} aria-controls="g-results" />
          {matches.length > 0 && (
            <ul id="g-results" role="listbox" className="absolute top-full z-30 mt-1 max-h-72 w-full overflow-auto rounded-lg border border-border bg-popover p-1 shadow-lift">
              {matches.map((m) => (
                <li key={m.sha} role="option" aria-selected={selected === m.sha}>
                  <button type="button" onClick={() => goTo(m.sha)} className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-accent">
                    <span className="font-mono text-xs text-muted-foreground">{m.sha.slice(0, 7)}</span>
                    <span className="truncate">{m.subject}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <label className="flex h-9 items-center gap-2 text-sm">
          <Switch checked={clustering} onCheckedChange={setClustering} aria-label="Cluster linear runs" />
          <Layers className="size-4 text-muted-foreground" /> Cluster linear runs
        </label>
        {!isDemo && unloaded.length > 0 && (
          <div className="flex items-end gap-1.5">
            <div>
              <Label htmlFor="g-branch" className="mb-1 block text-xs text-muted-foreground">
                Load another branch ({unloaded.length} not loaded)
              </Label>
              <NativeSelect id="g-branch" defaultValue="" onChange={(e) => e.target.value && void run(e.target.value, () => loadBranch(e.target.value))} disabled={Boolean(busy)}>
                <option value="">Choose a branch…</option>
                {unloaded.slice(0, 200).map((b) => (
                  <option key={b.name} value={b.name}>
                    {b.name}
                  </option>
                ))}
              </NativeSelect>
            </div>
          </div>
        )}
        <div className="ml-auto flex items-center gap-2">
          {busy && (
            <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" /> Loading {busy}…
            </span>
          )}
          <Button variant="outline" size="sm" onClick={toggleFullscreen}>
            {fullscreen ? <Minimize2 /> : <Maximize2 />} {fullscreen ? "Exit fullscreen" : "Fullscreen"}
          </Button>
        </div>
      </div>
      {err && <p className="mb-2 text-sm text-destructive">{err}</p>}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div ref={containerRef} className="relative h-[70dvh] min-h-[420px] overflow-hidden rounded-xl border border-border bg-card shadow-soft">
          <GraphCanvas nodes={nodes} edges={edges} onSelect={select} focus={focus} />
          {fullscreen && (
            <Button variant="outline" size="sm" className="absolute right-3 top-3 z-10" onClick={toggleFullscreen}>
              <Minimize2 /> Exit
            </Button>
          )}
          <div className="pointer-events-none absolute left-3 top-3 rounded-md bg-card/90 px-2 py-1 text-xs text-muted-foreground shadow-soft">
            {num(shownCommits)} of {pluralize(d.all.length, "commit")} · {pluralize(totalRows, "row")} · {pluralize(layout.laneCount, "lane")}
          </div>
        </div>
        <aside className="rounded-xl border border-border bg-card p-4 shadow-soft" aria-live="polite">
          {sel ? (
            <div>
              <div className="flex items-start justify-between gap-2">
                <p className="font-serif text-lg font-semibold leading-snug">{sel.subject || "(no message)"}</p>
                <Button variant="ghost" size="icon-sm" onClick={() => setSelected(null)} aria-label="Close details">
                  <X />
                </Button>
              </div>
              <div className="mt-2 flex items-center gap-2 text-sm">
                <Avatar src={sel.authorAvatar} name={sel.authorDisplay} size={22} />
                {sel.authorDisplay} · {fmtDate(sel.time)}
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <CategoryBadge c={sel} />
                {(d.tagsBySha.get(sel.sha) ?? []).map((t) => (
                  <Badge key={t}>{t}</Badge>
                ))}
                {(d.branchesBySha.get(sel.sha) ?? []).map((b) => (
                  <Badge key={b} variant="secondary">
                    {b}
                  </Badge>
                ))}
                {layout.byId.get(sel.sha)?.truncated && <Badge variant="warning">Parent not fetched</Badge>}
              </div>
              <CommitDetails key={sel.sha} commit={sel} />
            </div>
          ) : (
            <div className="text-sm text-muted-foreground">
              <p className="font-medium text-foreground">Select a commit</p>
              <p className="mt-1">Click a dot to see its details. Numbered circles are runs of linear commits; click one to expand it.</p>
              <ul className="mt-4 space-y-2">
                <li className="flex items-center gap-2">
                  <span className="size-3 rounded-full" style={{ background: laneColor(0) }} /> Commit
                </li>
                <li className="flex items-center gap-2">
                  <span className="size-3 rounded-full border-2 bg-card" style={{ borderColor: laneColor(0) }} /> Merge commit (two or more parents)
                </li>
                <li className="flex items-center gap-2">
                  <span className="rounded bg-primary-soft px-1.5 text-[10px] font-medium text-primary">v1.0</span> Tag
                </li>
                <li className="flex items-center gap-2">
                  <span className="rounded border border-secondary/40 bg-secondary-soft px-1.5 text-[10px] font-medium text-secondary">main</span> Branch head
                </li>
              </ul>
              <p className="mt-4 text-xs">Lane colors only separate lines visually; they do not identify branches.</p>
            </div>
          )}
        </aside>
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
        {visible < layout.nodes.length && (
          <Button variant="outline" onClick={() => setVisible((v) => v + PAGE)}>
            <GitBranchPlus /> Show {Math.min(PAGE, layout.nodes.length - visible)} older commits
          </Button>
        )}
        {visible >= layout.nodes.length && !a.coverage.complete && !isDemo && (
          <Button variant="outline" disabled={Boolean(busy)} onClick={() => void run("older history", async () => {
            await loadOlder(3);
            setVisible((v) => v + PAGE);
          })}>
            Fetch older history from GitHub
          </Button>
        )}
      </div>
    </div>
  );
}
