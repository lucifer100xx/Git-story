"use client";

import * as React from "react";
import { pluralize } from "@/lib/analysis/text";
import { ChevronDown, ChevronRight, ExternalLink as ExternalIcon, File, FileMinus, FilePlus, FileSymlink, Folder, Loader2, Search } from "lucide-react";
import { useAnalysis } from "@/components/repo/repo-provider";
import { CoverageNotice } from "@/components/repo/repo-chrome";
import { Avatar, EmptyState, PageHeader, Stat } from "@/components/common";
import { ChartCard } from "@/components/charts/chart-card";
import { FileTreemap } from "@/components/charts/lazy";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { derive, enrichCommit, type EnrichedCommit } from "@/lib/analysis/derive";
import { buildTree, fileStats, type TreeNode } from "@/lib/analysis/files";
import { apiGet, describeError } from "@/lib/analyzer/api";
import type { Commit, FileChange } from "@/lib/types";
import { fmtDate, num } from "@/lib/format";
import { cn } from "@/lib/utils";

interface FileEvent {
  commit: EnrichedCommit;
  change: (FileChange & { patch?: string }) | null;
}

function PatchView({ patch }: { patch: string }) {
  const lines = patch.split("\n").slice(0, 600);
  return (
    <pre className="max-h-96 overflow-auto rounded-lg border border-border bg-subtle py-2 font-mono text-[12px] leading-5">
      {lines.map((l, i) => (
        <div
          key={i}
          className={cn(
            "px-3 whitespace-pre",
            l.startsWith("+") && "bg-success-soft text-success",
            l.startsWith("-") && "bg-destructive/10 text-destructive",
            l.startsWith("@@") && "bg-muted text-muted-foreground",
          )}
        >
          {l || " "}
        </div>
      ))}
      {patch.split("\n").length > 600 && <div className="px-3 text-muted-foreground">… patch truncated, open it on GitHub for the full diff</div>}
    </pre>
  );
}

const STATUS: Record<string, { icon: React.ComponentType<{ className?: string }>; label: string; variant: "success" | "destructive" | "secondary" | "muted" }> = {
  added: { icon: FilePlus, label: "Created", variant: "success" },
  removed: { icon: FileMinus, label: "Deleted", variant: "destructive" },
  renamed: { icon: FileSymlink, label: "Renamed", variant: "secondary" },
};

function FileHistory({ path }: { path: string }) {
  const a = useAnalysis();
  const d = derive(a);
  const demo = a.scope === "demo";
  const [fetched, setFetched] = React.useState<{ events: FileEvent[]; complete: boolean } | null>(null);
  // The demo has every file list locally; real repositories ask GitHub for the path's history.
  const demoEvents = React.useMemo<FileEvent[] | null>(
    () => (demo ? d.main.filter((c) => c.files?.some((f) => f.filename === path)).map((c) => ({ commit: c, change: c.files!.find((f) => f.filename === path)! })) : null),
    [demo, d, path],
  );
  const events = demoEvents ?? fetched?.events ?? null;
  const complete = demoEvents ? true : (fetched?.complete ?? false);
  const [error, setError] = React.useState<string | null>(null);
  const [open, setOpen] = React.useState<string | null>(null);
  const [details, setDetails] = React.useState<Map<string, (FileChange & { patch?: string }) | null>>(new Map());
  const [loadingDetail, setLoadingDetail] = React.useState<string | null>(null);

  // The parent keys this component by path, so state starts fresh for each file.
  React.useEffect(() => {
    if (demo) return;
    const ac = new AbortController();
    (async () => {
      const out: FileEvent[] = [];
      let done = false;
      for (let page = 1; page <= 3; page++) {
        const r = await apiGet<Commit[]>("commits", { owner: a.repo.owner, repo: a.repo.name, sha: a.repo.defaultBranch, path, page }, ac.signal);
        for (const c of r.data) {
          const ec = d.bySha.get(c.sha) ?? enrichCommit(c, true);
          out.push({ commit: ec, change: ec.files?.find((f) => f.filename === path || f.previousFilename === path) ?? null });
        }
        if (!r.meta.link?.next) {
          done = true;
          break;
        }
      }
      return { out, done };
    })()
      .then(({ out, done }) => setFetched({ events: out, complete: done }))
      .catch((e) => {
        if (!ac.signal.aborted) setError(describeError(e).message);
      });
    return () => ac.abort();
  }, [path, demo, a.repo, d]);

  const toggle = async (ev: FileEvent) => {
    const sha = ev.commit.sha;
    if (open === sha) {
      setOpen(null);
      return;
    }
    setOpen(sha);
    if (demo || details.has(sha)) return;
    setLoadingDetail(sha);
    try {
      const r = await apiGet<{ commit: Commit; file: (FileChange & { patch?: string }) | null }>("commit", { owner: a.repo.owner, repo: a.repo.name, sha, patchFor: path });
      setDetails((m) => new Map(m).set(sha, r.data.file));
    } catch (e) {
      setError(describeError(e).message);
    } finally {
      setLoadingDetail(null);
    }
  };

  if (error && !events) return <p className="text-sm text-destructive">{error}</p>;
  if (!events)
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" /> Loading history of {path}…
      </p>
    );

  const authors = new Map<string, { n: number; avatar: string | null }>();
  for (const e of events) authors.set(e.commit.authorDisplay, { n: (authors.get(e.commit.authorDisplay)?.n ?? 0) + 1, avatar: e.commit.authorAvatar });
  const topAuthors = [...authors.entries()].sort((x, y) => y[1].n - x[1].n).slice(0, 5);
  const oldest = events[events.length - 1];
  const known = events.map((e) => details.get(e.commit.sha) ?? e.change).filter(Boolean) as FileChange[];
  const adds = known.reduce((s, f) => s + f.additions, 0);
  const dels = known.reduce((s, f) => s + f.deletions, 0);
  const renames = known.filter((f) => f.status === "renamed" && f.previousFilename);
  const inTree = a.tree?.entries.some((e) => e.path === path);

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Commits touching file" value={`${num(events.length)}${complete ? "" : "+"}`} hint={complete ? "Full path history" : "First 300 from GitHub"} />
        <Stat label={complete ? "First appeared" : "Earliest loaded"} value={oldest ? fmtDate(oldest.commit.time, { month: "short", year: "numeric" }) : "—"} hint={oldest ? `${oldest.commit.sha.slice(0, 7)} by ${oldest.commit.authorDisplay}` : undefined} />
        <Stat label="Latest change" value={events[0] ? fmtDate(events[0].commit.time, { month: "short", year: "numeric" }) : "—"} />
        <Stat label="Lines (known)" value={known.length ? `+${num(adds)} −${num(dels)}` : "—"} hint={known.length ? `from ${pluralize(known.length, "commit")} with details` : "Open a commit to load its diff"} />
      </div>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-muted-foreground">Top contributors:</span>
        {topAuthors.map(([name, v]) => (
          <span key={name} className="inline-flex items-center gap-1.5 rounded-full bg-muted py-0.5 pl-0.5 pr-2 text-xs">
            <Avatar src={v.avatar} name={name} size={18} /> {name} · {v.n}
          </span>
        ))}
        {a.tree && <Badge variant={inTree ? "success" : "destructive"}>{inTree ? "Exists on default branch" : "Not on default branch now"}</Badge>}
      </div>
      {renames.length > 0 && (
        <div className="rounded-lg border border-border bg-subtle p-3 text-sm">
          <p className="font-medium">Rename history (from loaded diffs)</p>
          <ul className="mt-1 space-y-0.5 font-mono text-xs">
            {renames.map((r) => (
              <li key={`${r.previousFilename}-${r.filename}`}>
                {r.previousFilename} → {r.filename}
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="text-xs text-muted-foreground">
        GitHub&apos;s path history does not follow renames, so commits made under an older name are not listed.
        {!complete && " Only the most recent 300 commits for this path were loaded."}
      </p>
      <ol className="relative ml-2 border-l border-border">
        {events.map((ev) => {
          const change = details.get(ev.commit.sha) ?? ev.change;
          const st = change ? STATUS[change.status] : undefined;
          const isOldest = complete && ev === oldest;
          return (
            <li key={ev.commit.sha} className="relative pb-3 pl-6">
              <span className={cn("absolute -left-[5px] top-2.5 size-2.5 rounded-full", st?.variant === "success" || isOldest ? "bg-success" : st?.variant === "destructive" ? "bg-destructive" : "bg-primary")} />
              <button type="button" onClick={() => void toggle(ev)} className="flex w-full items-start gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-accent" aria-expanded={open === ev.commit.sha}>
                {open === ev.commit.sha ? <ChevronDown className="mt-0.5 size-4 shrink-0" /> : <ChevronRight className="mt-0.5 size-4 shrink-0" />}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{ev.commit.subject}</span>
                  <span className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    {fmtDate(ev.commit.time)} · {ev.commit.authorDisplay} · <span className="font-mono">{ev.commit.sha.slice(0, 7)}</span>
                    {st && (
                      <Badge variant={st.variant}>
                        <st.icon /> {st.label}
                      </Badge>
                    )}
                    {!st && isOldest && <Badge variant="success">Earliest commit for this path</Badge>}
                    {change && (
                      <span className="font-mono">
                        <span className="text-success">+{change.additions}</span> <span className="text-destructive">−{change.deletions}</span>
                      </span>
                    )}
                  </span>
                </span>
              </button>
              {open === ev.commit.sha && (
                <div className="ml-6 mt-1">
                  {loadingDetail === ev.commit.sha && (
                    <p className="flex items-center gap-2 text-sm text-muted-foreground">
                      <Loader2 className="size-4 animate-spin" /> Loading diff…
                    </p>
                  )}
                  {change?.patch ? <PatchView patch={change.patch} /> : loadingDetail !== ev.commit.sha && <p className="text-sm text-muted-foreground">{demo ? "Demo data has no patches." : "GitHub did not return a text patch (binary or very large change)."}</p>}
                  {ev.commit.htmlUrl && (
                    <a href={ev.commit.htmlUrl} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
                      Open commit on GitHub <ExternalIcon className="size-3" />
                    </a>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function TreeItem({ node, depth, selected, onSelect, max, openDirs, toggleDir }: { node: TreeNode; depth: number; selected: string | null; onSelect: (p: string) => void; max: number; openDirs: Set<string>; toggleDir: (p: string) => void }) {
  const isOpen = openDirs.has(node.path);
  const heat = node.changes ? Math.min(4, 1 + Math.floor((node.changes / Math.max(max, 1)) * 3.999)) : 0;
  return (
    <li>
      <button
        type="button"
        onClick={() => (node.type === "tree" ? toggleDir(node.path) : onSelect(node.path))}
        aria-expanded={node.type === "tree" ? isOpen : undefined}
        aria-current={selected === node.path ? "true" : undefined}
        className={cn("flex w-full items-center gap-1.5 rounded-md py-1 pr-2 text-left text-[13px] hover:bg-accent", selected === node.path && "bg-primary-soft font-medium")}
        style={{ paddingLeft: 6 + depth * 14 }}
      >
        {node.type === "tree" ? isOpen ? <ChevronDown className="size-3.5 shrink-0" /> : <ChevronRight className="size-3.5 shrink-0" /> : <span className="w-3.5" />}
        {node.type === "tree" ? <Folder className="size-3.5 shrink-0 text-secondary" /> : <File className="size-3.5 shrink-0 text-muted-foreground" />}
        <span className="min-w-0 flex-1 truncate">{node.name}</span>
        {node.changes > 0 && (
          <span className="flex items-center gap-1 text-[11px] tabular-nums text-muted-foreground">
            <span className="size-2 rounded-sm" style={{ background: `var(--heat-${heat})` }} />
            {node.changes}
          </span>
        )}
      </button>
      {node.type === "tree" && isOpen && (
        <ul>
          {node.children.slice(0, 500).map((c) => (
            <TreeItem key={c.path} node={c} depth={depth + 1} selected={selected} onSelect={onSelect} max={max} openDirs={openDirs} toggleDir={toggleDir} />
          ))}
          {node.children.length > 500 && <li className="py-1 text-xs text-muted-foreground" style={{ paddingLeft: 20 + depth * 14 }}>{node.children.length - 500} more…</li>}
        </ul>
      )}
    </li>
  );
}

export function CodeView() {
  const a = useAnalysis();
  const d = derive(a);
  const stats = React.useMemo(() => fileStats(a, d), [a, d]);
  const changeMap = React.useMemo(() => new Map(stats.files.map((f) => [f.path, f.commits])), [stats]);
  const tree = React.useMemo(() => {
    const entries = a.tree?.entries ?? stats.files.map((f) => ({ path: f.path, type: "blob" as const }));
    return buildTree(entries, changeMap);
  }, [a.tree, stats, changeMap]);
  const [selected, setSelected] = React.useState<string | null>(stats.files[0]?.path ?? null);
  const [openDirs, setOpenDirs] = React.useState<Set<string>>(new Set([""]));
  const [manual, setManual] = React.useState("");
  const [sort, setSort] = React.useState<"commits" | "lines">("commits");
  const maxFile = stats.files[0]?.commits ?? 1;
  const toggleDir = (p: string) =>
    setOpenDirs((s) => {
      const n = new Set(s);
      if (n.has(p)) n.delete(p);
      else n.add(p);
      return n;
    });

  const topDirs = stats.dirs.filter((x) => !x.path.includes("/") || x.path.split("/").length === 2).slice(0, 24);
  const treemapData = (stats.dirs.filter((x) => x.path.split("/").length === 1).length >= 3 ? stats.dirs.filter((x) => x.path.split("/").length === 1) : topDirs).slice(0, 20).map((x) => ({ name: x.path, size: x.files, commits: x.commits }));
  const maxDir = Math.max(1, ...treemapData.map((t) => t.commits));
  const ranked = [...stats.files].sort((x, y) => (sort === "commits" ? y.commits - x.commits : y.additions + y.deletions - (x.additions + x.deletions))).slice(0, 25);

  const select = (p: string) => {
    setSelected(p);
    const parts = p.split("/");
    setOpenDirs((s) => {
      const n = new Set(s);
      for (let i = 1; i < parts.length; i++) n.add(parts.slice(0, i).join("/"));
      return n;
    });
  };

  return (
    <div>
      <PageHeader eyebrow="Code evolution" title="How the code changed" description="Where change concentrates, and the full history of any file." />
      <CoverageNotice className="mb-5" />
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Files on default branch" value={a.tree ? `${num(a.tree.entries.filter((e) => e.type === "blob").length)}${a.tree.truncated ? "+" : ""}` : "—"} />
        <Stat label="Files changed in sample" value={num(stats.files.length)} />
        <Stat label="Commits with file lists" value={`${num(stats.sampleSize)} of ${num(stats.totalAnalyzed)}`} hint="Change frequencies use this sample" />
        <Stat label="Deleted files seen" value={num(stats.files.filter((f) => f.removed).length)} hint="Within the sample" />
      </div>

      {stats.sampleSize === 0 && (
        <EmptyState title="No file-level data yet" className="mb-6">
          File lists were not fetched for this analysis. Raise “Changed-file depth” in Settings and refresh, or pick a file from the explorer to load its history directly from GitHub.
        </EmptyState>
      )}

      <div className="grid gap-4 xl:grid-cols-2">
        {stats.sampleSize > 0 && (
          <ChartCard
            title="Change heatmap"
            description={`Area shows files changed per folder; darker means more changes. Based on ${num(stats.sampleSize)} recent commits.`}
            table={{ columns: ["Folder", "Files changed", "Changes"], rows: treemapData.map((t) => [t.name, t.size, t.commits]) }}
            height={300}
          >
            <FileTreemap data={treemapData} max={maxDir} onSelect={(name) => setOpenDirs((s) => new Set(s).add(name))} />
          </ChartCard>
        )}
        {stats.sampleSize > 0 && (
          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <CardTitle className="text-base">Most frequently changed files</CardTitle>
              <div className="flex gap-1 rounded-lg bg-muted p-0.5 text-xs">
                {(["commits", "lines"] as const).map((k) => (
                  <button key={k} type="button" onClick={() => setSort(k)} aria-pressed={sort === k} className={cn("rounded-md px-2 py-1", sort === k ? "bg-card shadow-soft" : "text-muted-foreground")}>
                    By {k}
                  </button>
                ))}
              </div>
            </CardHeader>
            <CardContent>
              <ul className="max-h-[300px] divide-y divide-border overflow-auto">
                {ranked.map((f) => (
                  <li key={f.path}>
                    <button type="button" onClick={() => select(f.path)} className={cn("flex w-full items-center gap-3 py-1.5 text-left text-sm hover:bg-accent", selected === f.path && "bg-primary-soft")}>
                      <span className="h-1.5 w-16 shrink-0 overflow-hidden rounded-full bg-muted">
                        <span className="block h-full bg-primary" style={{ width: `${(f.commits / maxFile) * 100}%` }} />
                      </span>
                      <span className="min-w-0 flex-1 truncate font-mono text-xs">{f.path}</span>
                      {f.removed && <Badge variant="destructive">deleted</Badge>}
                      <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                        {f.commits}× · <span className="text-success">+{num(f.additions)}</span> <span className="text-destructive">−{num(f.deletions)}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        )}
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-[340px_minmax(0,1fr)]">
        <Card className="overflow-hidden">
          <CardHeader>
            <CardTitle className="text-base">File explorer</CardTitle>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (manual.trim()) select(manual.trim().replace(/^\/+/, ""));
              }}
              className="mt-2 flex gap-1"
            >
              <Input value={manual} onChange={(e) => setManual(e.target.value)} placeholder="Type any path" className="font-mono text-xs" aria-label="File path" />
              <Button type="submit" size="icon" variant="outline" aria-label="Open path">
                <Search />
              </Button>
            </form>
          </CardHeader>
          <CardContent className="max-h-[70dvh] overflow-auto px-2">
            {!a.tree && <p className="px-2 pb-2 text-xs text-muted-foreground">The full file tree was unavailable; showing files seen in commits.</p>}
            <ul role="tree" aria-label="Repository files">
              {tree.children.map((c) => (
                <TreeItem key={c.path} node={c} depth={0} selected={selected} onSelect={select} max={maxFile} openDirs={openDirs} toggleDir={toggleDir} />
              ))}
            </ul>
          </CardContent>
        </Card>
        <Card className="min-w-0">
          <CardHeader>
            <CardTitle className="truncate font-mono text-base">{selected ?? "Select a file"}</CardTitle>
          </CardHeader>
          <CardContent>{selected ? <FileHistory key={selected} path={selected} /> : <p className="text-sm text-muted-foreground">Choose a file in the explorer or the list above to see its history.</p>}</CardContent>
        </Card>
      </div>
    </div>
  );
}
