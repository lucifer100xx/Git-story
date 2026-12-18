"use client";

import * as React from "react";
import { pluralize } from "@/lib/analysis/text";
import { useWindowVirtualizer } from "@tanstack/react-virtual";
import { ChevronDown, ChevronRight, ExternalLink as ExternalIcon, FilterX, GitMerge, Loader2, Search } from "lucide-react";
import { useAnalysis, useRepo } from "@/components/repo/repo-provider";
import { CoverageNotice } from "@/components/repo/repo-chrome";
import { CommitDetails } from "@/components/repo/commit-details";
import { Avatar, EmptyState, PageHeader } from "@/components/common";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Label, NativeSelect } from "@/components/ui/input";
import { derive, enrichCommit, type EnrichedCommit } from "@/lib/analysis/derive";
import { CATEGORIES, CATEGORY_LABEL, type Category } from "@/lib/analysis/categorize";
import { reachable } from "@/lib/analyzer/run";
import { apiGet, describeError } from "@/lib/analyzer/api";
import type { Commit } from "@/lib/types";
import { fmtDate, num } from "@/lib/format";
import { cn } from "@/lib/utils";

const CATEGORY_VARIANT: Partial<Record<Category, "default" | "secondary" | "warning" | "muted" | "outline">> = {
  feature: "default",
  fix: "warning",
  refactor: "secondary",
  merge: "muted",
  release: "default",
};

export function CategoryBadge({ c }: { c: EnrichedCommit }) {
  return (
    <Badge variant={CATEGORY_VARIANT[c.category] ?? "outline"} title={c.categorySource === "keyword" ? "Inferred from keywords in the message" : c.categorySource === "conventional" ? "From a Conventional Commits prefix" : c.categorySource === "structure" ? "From the commit graph" : c.categorySource === "files" ? "From the changed files" : "Unclassified"}>
      {CATEGORY_LABEL[c.category]}
      {c.categorySource === "keyword" && <span aria-label="inferred">*</span>}
    </Badge>
  );
}

function CommitRow({ c, tags, branches, expanded, onToggle }: { c: EnrichedCommit; tags: string[]; branches: string[]; expanded: boolean; onToggle: () => void }) {
  const id = `commit-${c.sha}`;
  return (
    <div className="relative pl-10 sm:pl-12">
      <span className={cn("absolute left-[13px] top-4 size-3 rounded-full border-2 border-card ring-2 sm:left-[17px]", c.category === "merge" ? "bg-card ring-muted-foreground" : "bg-primary ring-primary/30")} aria-hidden="true" />
      <div className={cn("rounded-xl border border-transparent px-3 py-2.5 transition-colors", expanded ? "border-border bg-card shadow-soft" : "hover:bg-card/70")}>
        <div className="flex items-start gap-3">
          <Avatar src={c.authorAvatar} name={c.authorDisplay} size={28} className="mt-0.5" />
          <div className="min-w-0 flex-1">
            <button type="button" onClick={onToggle} aria-expanded={expanded} aria-controls={id} className="flex w-full items-start gap-1.5 text-left">
              {expanded ? <ChevronDown className="mt-0.5 size-4 shrink-0 text-muted-foreground" /> : <ChevronRight className="mt-0.5 size-4 shrink-0 text-muted-foreground" />}
              <span className="text-[14px] font-medium leading-snug break-words">{c.subject || "(no message)"}</span>
            </button>
            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 pl-5 text-xs text-muted-foreground">
              <span className="font-medium text-foreground/80">{c.authorDisplay}</span>
              <span>{new Date(c.time).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", timeZone: "UTC" })} UTC</span>
              {c.htmlUrl ? (
                <a href={c.htmlUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-0.5 font-mono hover:text-primary">
                  {c.sha.slice(0, 7)} <ExternalIcon className="size-3" />
                </a>
              ) : (
                <span className="font-mono">{c.sha.slice(0, 7)}</span>
              )}
              <CategoryBadge c={c} />
              {c.parents.length > 1 && (
                <Badge variant="muted">
                  <GitMerge /> {c.parents.length} parents
                </Badge>
              )}
              {c.additions !== undefined && (
                <span className="font-mono">
                  <span className="text-success">+{num(c.additions)}</span> <span className="text-destructive">−{num(c.deletions ?? 0)}</span>
                  {c.changedFiles !== undefined && <span> · {pluralize(c.changedFiles, "file")}</span>}
                </span>
              )}
              {tags.map((t) => (
                <Badge key={t} variant="default">
                  {t}
                </Badge>
              ))}
              {branches.map((b) => (
                <Badge key={b} variant="secondary">
                  {b}
                </Badge>
              ))}
              {!c.onDefault && <Badge variant="outline">not on default branch</Badge>}
            </div>
          </div>
        </div>
        {expanded && (
          <div id={id} className="pl-10">
            <CommitDetails commit={c} />
          </div>
        )}
      </div>
    </div>
  );
}

type Row = { type: "day"; key: string; day: string; count: number } | { type: "commit"; key: string; commit: EnrichedCommit };

export function TimelineView() {
  const a = useAnalysis();
  const { loadOlder, isDemo } = useRepo();
  const d = derive(a);
  const [author, setAuthor] = React.useState("");
  const [branch, setBranch] = React.useState("");
  const [category, setCategory] = React.useState("");
  const [from, setFrom] = React.useState("");
  const [to, setTo] = React.useState("");
  const [query, setQuery] = React.useState("");
  const [pathInput, setPathInput] = React.useState("");
  const [pathResult, setPathResult] = React.useState<{ path: string; commits: EnrichedCommit[]; partial: boolean } | null>(null);
  const [pathState, setPathState] = React.useState<{ loading: boolean; error: string | null }>({ loading: false, error: null });
  const [expanded, setExpanded] = React.useState<Set<string>>(new Set());
  const [loadingOlder, setLoadingOlder] = React.useState(false);
  const [olderError, setOlderError] = React.useState<string | null>(null);

  const branchOptions = [a.repo.defaultBranch, ...a.coverage.branchesLoaded];
  const branchSet = React.useMemo(() => {
    if (!branch) return null;
    const head = a.branches.find((b) => b.name === branch)?.sha ?? (branch === a.repo.defaultBranch ? d.main[0]?.sha : undefined);
    return head ? reachable(head, d.bySha) : new Set<string>();
  }, [branch, a.branches, a.repo.defaultBranch, d]);

  const searchPath = async () => {
    const p = pathInput.trim().replace(/^\/+/, "");
    if (!p) {
      setPathResult(null);
      return;
    }
    if (isDemo || d.main.every((c) => c.files || c.parents.length > 1)) {
      // All commits have file details: filter locally (exact folder or file prefix match).
      const list = d.all.filter((c) => c.files?.some((f) => f.filename === p || f.filename.startsWith(p.endsWith("/") ? p : `${p}/`) || f.previousFilename === p));
      setPathResult({ path: p, commits: list, partial: false });
      return;
    }
    setPathState({ loading: true, error: null });
    try {
      const out: EnrichedCommit[] = [];
      let partial = false;
      for (let page = 1; page <= 3; page++) {
        const r = await apiGet<Commit[]>("commits", { owner: a.repo.owner, repo: a.repo.name, sha: a.repo.defaultBranch, path: p, page });
        out.push(...r.data.map((c) => d.bySha.get(c.sha) ?? enrichCommit(c, true)));
        if (!r.meta.link?.next) break;
        if (page === 3) partial = true;
      }
      setPathResult({ path: p, commits: out, partial });
      setPathState({ loading: false, error: null });
    } catch (e) {
      setPathState({ loading: false, error: describeError(e).message });
    }
  };

  const filtered = React.useMemo(() => {
    const fromT = from ? Date.parse(`${from}T00:00:00Z`) : -Infinity;
    const toT = to ? Date.parse(`${to}T23:59:59Z`) : Infinity;
    const q = query.trim().toLowerCase();
    const source = pathResult ? pathResult.commits : [...d.all].sort((x, y) => y.time - x.time);
    return source.filter(
      (c) =>
        (!author || c.authorKey === author) &&
        (!branchSet || branchSet.has(c.sha)) &&
        (!category || c.category === category) &&
        c.time >= fromT &&
        c.time <= toT &&
        (!q || c.message.toLowerCase().includes(q) || c.sha.startsWith(q)),
    );
  }, [d.all, author, branchSet, category, from, to, query, pathResult]);

  const rows = React.useMemo(() => {
    const out: Row[] = [];
    let currentDay = "";
    const counts = new Map<string, number>();
    for (const c of filtered) {
      const day = new Date(c.time).toISOString().slice(0, 10);
      counts.set(day, (counts.get(day) ?? 0) + 1);
    }
    for (const c of filtered) {
      const day = new Date(c.time).toISOString().slice(0, 10);
      if (day !== currentDay) {
        out.push({ type: "day", key: `day-${day}`, day, count: counts.get(day)! });
        currentDay = day;
      }
      out.push({ type: "commit", key: c.sha, commit: c });
    }
    return out;
  }, [filtered]);

  const listRef = React.useRef<HTMLDivElement>(null);
  const [offset, setOffset] = React.useState(0);
  React.useLayoutEffect(() => {
    setOffset(listRef.current?.offsetTop ?? 0);
  }, []);
  const virtualizer = useWindowVirtualizer({
    count: rows.length,
    estimateSize: (i) => (rows[i].type === "day" ? 44 : 76),
    overscan: 8,
    scrollMargin: offset,
    getItemKey: (i) => rows[i].key,
  });

  const tagsBySha = d.tagsBySha;
  const branchesBySha = d.branchesBySha;
  const anyFilter = author || branch || category || from || to || query || pathResult;
  const reset = () => {
    setAuthor("");
    setBranch("");
    setCategory("");
    setFrom("");
    setTo("");
    setQuery("");
    setPathInput("");
    setPathResult(null);
  };

  return (
    <div>
      <PageHeader eyebrow="Timeline" title="Commit timeline" description={`${pluralize(d.all.length, "commit")} analyzed, newest first. Expand a commit to see its files and changes.`} />
      <CoverageNotice className="mb-5" />

      <div className="sticky top-14 z-20 -mx-4 mb-4 border-b border-border bg-background/95 px-4 py-3 backdrop-blur-sm sm:-mx-8 sm:px-8">
        <div className="grid grid-cols-2 gap-2 md:grid-cols-4 xl:grid-cols-8">
          <div className="col-span-2 flex flex-col gap-1">
            <Label htmlFor="tl-q" className="text-xs text-muted-foreground">
              Search messages or SHA
            </Label>
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input id="tl-q" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="e.g. login, a1b2c3d" className="pl-8" />
            </div>
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor="tl-author" className="text-xs text-muted-foreground">
              Author
            </Label>
            <NativeSelect id="tl-author" value={author} onChange={(e) => setAuthor(e.target.value)}>
              <option value="">All authors</option>
              {d.authors.map((x) => (
                <option key={x.key} value={x.key}>
                  {x.display} ({x.commits})
                </option>
              ))}
            </NativeSelect>
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor="tl-branch" className="text-xs text-muted-foreground">
              Branch
            </Label>
            <NativeSelect id="tl-branch" value={branch} onChange={(e) => setBranch(e.target.value)}>
              <option value="">All loaded</option>
              {branchOptions.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </NativeSelect>
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor="tl-cat" className="text-xs text-muted-foreground">
              Kind of change
            </Label>
            <NativeSelect id="tl-cat" value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="">All kinds</option>
              {CATEGORIES.filter((c) => d.categoryCounts[c]).map((c) => (
                <option key={c} value={c}>
                  {CATEGORY_LABEL[c]} ({d.categoryCounts[c]})
                </option>
              ))}
            </NativeSelect>
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor="tl-from" className="text-xs text-muted-foreground">
              From
            </Label>
            <Input id="tl-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor="tl-to" className="text-xs text-muted-foreground">
              To
            </Label>
            <Input id="tl-to" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </div>
          <form
            className="col-span-2 flex flex-col gap-1 md:col-span-3 xl:col-span-1"
            onSubmit={(e) => {
              e.preventDefault();
              void searchPath();
            }}
          >
            <Label htmlFor="tl-path" className="text-xs text-muted-foreground">
              File or folder path
            </Label>
            <div className="flex gap-1">
              <Input id="tl-path" value={pathInput} onChange={(e) => setPathInput(e.target.value)} placeholder="src/app" className="font-mono text-xs" />
              <Button type="submit" variant="outline" size="icon" aria-label="Filter by path" disabled={pathState.loading}>
                {pathState.loading ? <Loader2 className="animate-spin" /> : <Search />}
              </Button>
            </div>
          </form>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
          <span aria-live="polite">
            Showing {num(filtered.length)} commit{filtered.length === 1 ? "" : "s"}
            {pathResult && ` touching ${pathResult.path}${pathResult.partial ? " (first 300 from GitHub)" : ""}`}
          </span>
          {pathState.error && <span className="text-destructive">{pathState.error}</span>}
          <span>* = category inferred from keywords</span>
          {anyFilter && (
            <Button variant="ghost" size="sm" onClick={reset} className="h-7">
              <FilterX /> Clear filters
            </Button>
          )}
        </div>
      </div>

      {rows.length === 0 ? (
        <EmptyState title="No commits match these filters" />
      ) : (
        <div ref={listRef} className="relative">
          <div className="absolute bottom-0 left-[18px] top-0 w-px bg-border sm:left-[22px]" aria-hidden="true" />
          <div style={{ height: virtualizer.getTotalSize(), position: "relative" }}>
            {virtualizer.getVirtualItems().map((vi) => {
              const row = rows[vi.index];
              return (
                <div key={vi.key} data-index={vi.index} ref={virtualizer.measureElement} style={{ position: "absolute", top: 0, left: 0, width: "100%", transform: `translateY(${vi.start - virtualizer.options.scrollMargin}px)` }}>
                  {row.type === "day" ? (
                    <div className="relative flex items-center gap-3 pb-1 pt-4">
                      <span className="z-10 rounded-full border border-border bg-background px-3 py-1 font-serif text-sm font-semibold">{fmtDate(row.day, { weekday: "short", year: "numeric", month: "short", day: "numeric" })}</span>
                      <span className="text-xs text-muted-foreground">
                        {row.count} commit{row.count === 1 ? "" : "s"}
                      </span>
                    </div>
                  ) : (
                    <CommitRow
                      c={row.commit}
                      tags={tagsBySha.get(row.commit.sha) ?? []}
                      branches={branchesBySha.get(row.commit.sha) ?? []}
                      expanded={expanded.has(row.commit.sha)}
                      onToggle={() =>
                        setExpanded((s) => {
                          const n = new Set(s);
                          if (n.has(row.commit.sha)) n.delete(row.commit.sha);
                          else n.add(row.commit.sha);
                          return n;
                        })
                      }
                    />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {!a.coverage.complete && !pathResult && (
        <div className="mt-8 flex flex-col items-center gap-2 text-center">
          <p className="text-sm text-muted-foreground">
            {num(a.coverage.commitsFetched)} of {a.coverage.totalCommits ? num(a.coverage.totalCommits) : "?"} default-branch commits loaded.
          </p>
          <Button
            variant="outline"
            disabled={loadingOlder}
            onClick={async () => {
              setLoadingOlder(true);
              setOlderError(null);
              try {
                await loadOlder(3);
              } catch (err) {
                setOlderError(describeError(err).message);
              } finally {
                setLoadingOlder(false);
              }
            }}
          >
            {loadingOlder && <Loader2 className="animate-spin" />} Load 300 older commits
          </Button>
          {olderError && (
            <p className="text-sm text-destructive" role="alert">
              {olderError}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
