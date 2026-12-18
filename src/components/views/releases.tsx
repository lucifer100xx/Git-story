"use client";

import * as React from "react";
import { ChevronDown, ChevronRight, ExternalLink as ExternalIcon, Tag } from "lucide-react";
import { useAnalysis } from "@/components/repo/repo-provider";
import { CoverageNotice } from "@/components/repo/repo-chrome";
import { EmptyState, PageHeader, Stat } from "@/components/common";
import { ChartCard, SERIES } from "@/components/charts/chart-card";
import { HorizontalBars } from "@/components/charts/lazy";
import { Markdown } from "@/components/markdown";
import { Badge } from "@/components/ui/badge";
import { derive, median } from "@/lib/analysis/derive";
import { releaseJourney, type JourneyItem } from "@/lib/analysis/releases";
import { duration, fmtDate, num } from "@/lib/format";
import { cn } from "@/lib/utils";

function ReleaseTimeline({ items, selected, onSelect }: { items: JourneyItem[]; selected: string | null; onSelect: (n: string) => void }) {
  const first = items[0].time;
  const last = items[items.length - 1].time;
  const span = Math.max(last - first, 1);
  const minWidth = Math.max(640, items.length * 90);
  const years: number[] = [];
  for (let y = new Date(first).getUTCFullYear(); y <= new Date(last).getUTCFullYear(); y++) years.push(y);
  // Percent-based so the track fills the card; it scrolls only when releases get dense.
  const pos = (t: number) => `calc(40px + (100% - 80px) * ${(((t - first) / span) || 0).toFixed(5)})`;
  const onKey = (e: React.KeyboardEvent, i: number) => {
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      const next = items[Math.max(0, Math.min(items.length - 1, i + (e.key === "ArrowRight" ? 1 : -1)))];
      onSelect(next.name);
      document.getElementById(`rel-dot-${next.name}`)?.focus();
    }
  };
  return (
    <div className="overflow-x-auto rounded-xl border border-border bg-card shadow-soft" role="group" aria-label="Release timeline. Use arrow keys to move between releases.">
      <div className="relative h-48 w-full" style={{ minWidth }}>
        <div className="absolute left-5 right-5 top-1/2 h-px bg-border" />
        {years.map((y) => {
          const t = Date.UTC(y, 0, 1);
          if (t < first || t > last) return null;
          return (
            <div key={y} className="pointer-events-none absolute inset-y-0 -translate-x-1/2" style={{ left: pos(t) }} aria-hidden>
              <div className="mx-auto h-[calc(100%-1.5rem)] w-px border-l border-dashed border-border" />
              <span className="block text-center text-[10px] font-medium text-muted-foreground">{y}</span>
            </div>
          );
        })}
        {items.map((it, i) => {
          const up = i % 2 === 0;
          const active = selected === it.name;
          return (
            <div key={it.name} className="absolute top-1/2" style={{ left: pos(it.time) }}>
              <button
                id={`rel-dot-${it.name}`}
                type="button"
                onClick={() => onSelect(it.name)}
                onKeyDown={(e) => onKey(e, i)}
                tabIndex={active || (!selected && i === items.length - 1) ? 0 : -1}
                aria-pressed={active}
                aria-label={`${it.name}, ${fmtDate(it.time)}`}
                className={cn("absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-2 transition-transform", active ? "size-4 scale-110 border-primary bg-primary" : it.isRelease ? "size-3 border-primary bg-card hover:scale-125" : "size-2.5 border-muted-foreground bg-card hover:scale-125")}
              />
              <div className={cn("pointer-events-none absolute -translate-x-1/2 whitespace-nowrap text-center", up ? "bottom-4" : "top-4")}>
                <p className={cn("text-xs font-medium", active ? "text-primary" : "")}>{it.name}</p>
                <p className="text-[10px] text-muted-foreground">{fmtDate(it.time, { month: "short", year: "2-digit" })}</p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function ReleaseCard({ it, open, onToggle }: { it: JourneyItem; open: boolean; onToggle: () => void }) {
  return (
    <li id={`release-${it.name}`} className={cn("scroll-mt-24 rounded-xl border bg-card shadow-soft", open ? "border-primary/40" : "border-border")}>
      <button type="button" onClick={onToggle} aria-expanded={open} className="flex w-full items-start gap-3 p-4 text-left">
        {open ? <ChevronDown className="mt-1 size-4 shrink-0" /> : <ChevronRight className="mt-1 size-4 shrink-0" />}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-serif text-lg font-semibold">{it.title}</span>
            {it.title !== it.name && <Badge variant="outline" className="font-mono">{it.name}</Badge>}
            {!it.isRelease && <Badge variant="muted">Tag only</Badge>}
            {it.prerelease && <Badge variant="warning">Pre-release</Badge>}
          </div>
          <p className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-muted-foreground">
            <span>{fmtDate(it.time)}</span>
            {it.daysSincePrevious !== null && <span>{duration(it.daysSincePrevious * 86_400_000)} after the previous one</span>}
            {it.commitsSincePrevious !== null && (
              <span>
                {num(it.commitsSincePrevious)} commit{it.commitsSincePrevious === 1 ? "" : "s"} {it.daysSincePrevious === null ? "up to this point" : "since previous"}
                {!it.countExact && " (at least, within analyzed history)"}
              </span>
            )}
            {it.author && <span>by {it.author}</span>}
          </p>
        </div>
        {it.htmlUrl && (
          <a href={it.htmlUrl} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-primary hover:underline">
            GitHub <ExternalIcon className="size-3" />
          </a>
        )}
      </button>
      {open && <div className="border-t border-border px-5 py-4">{it.body ? <Markdown source={it.body} /> : <p className="text-sm text-muted-foreground">{it.isRelease ? "This release has no notes." : "Plain git tag without release notes."}</p>}</div>}
    </li>
  );
}

export function ReleasesView() {
  const a = useAnalysis();
  const d = derive(a);
  const items = React.useMemo(() => releaseJourney(a, d), [a, d]);
  const [selected, setSelected] = React.useState<string | null>(items[items.length - 1]?.name ?? null);
  const [open, setOpen] = React.useState<Set<string>>(() => new Set(items.length ? [items[items.length - 1].name] : []));
  const undated = a.tags.filter((t) => !items.some((i) => i.name === t.name)).length;

  const choose = (name: string) => {
    setSelected(name);
    setOpen((s) => new Set(s).add(name));
    requestAnimationFrame(() => document.getElementById(`release-${name}`)?.scrollIntoView({ behavior: "smooth", block: "nearest" }));
  };

  if (!items.length) {
    return (
      <div>
        <PageHeader eyebrow="Releases" title="Release journey" />
        <EmptyState icon={Tag} title="No releases or dated tags">
          {a.tags.length ? `${a.tags.length} tags exist, but none point to commits in the analyzed history, so their dates are unknown.` : "This repository has not published GitHub releases or git tags."}
        </EmptyState>
      </div>
    );
  }

  const gaps = items.map((i) => i.daysSincePrevious).filter((x): x is number => x !== null);
  const recent = [...items].reverse().slice(0, 15).reverse();
  return (
    <div>
      <PageHeader eyebrow="Releases" title="Release journey" description={a.releases.length ? `${num(a.releases.length)} GitHub releases${undated ? `; ${undated} tags without known dates are not shown` : ""}.` : "No GitHub releases; showing git tags dated by their tagged commit."} />
      <CoverageNotice className="mb-5" />
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="First" value={items[0].name} hint={fmtDate(items[0].time)} />
        <Stat label="Latest" value={items[items.length - 1].name} hint={fmtDate(items[items.length - 1].time)} />
        <Stat label="Median gap" value={gaps.length ? duration(median(gaps) * 86_400_000) : "—"} />
        <Stat label="Longest gap" value={gaps.length ? duration(Math.max(...gaps) * 86_400_000) : "—"} />
      </div>
      <ReleaseTimeline items={items} selected={selected} onSelect={choose} />
      <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <ol className="flex flex-col gap-3">
          {[...items].reverse().map((it) => (
            <ReleaseCard
              key={it.name}
              it={it}
              open={open.has(it.name)}
              onToggle={() =>
                setOpen((s) => {
                  const n = new Set(s);
                  if (n.has(it.name)) n.delete(it.name);
                  else n.add(it.name);
                  return n;
                })
              }
            />
          ))}
        </ol>
        <div className="flex flex-col gap-4">
          <ChartCard title="Time between releases" description="Days since the previous release (latest 15)" table={{ columns: ["Release", "Days", "Commits"], rows: recent.map((r) => [r.name, r.daysSincePrevious ?? "—", r.commitsSincePrevious ?? "—"]) }} height={Math.max(200, recent.length * 24)}>
            <HorizontalBars data={recent.filter((r) => r.daysSincePrevious !== null).map((r) => ({ name: r.name, value: r.daysSincePrevious! }))} color={SERIES[4]} valueLabel="Days" />
          </ChartCard>
          <ChartCard title="Commits between releases" description="Reachable from the tag but not from the previous one" table={{ columns: ["Release", "Commits"], rows: recent.map((r) => [r.name, r.commitsSincePrevious ?? "—"]) }} height={Math.max(200, recent.length * 24)}>
            <HorizontalBars data={recent.filter((r) => r.commitsSincePrevious !== null).map((r) => ({ name: r.name, value: r.commitsSincePrevious! }))} color={SERIES[1]} />
          </ChartCard>
        </div>
      </div>
    </div>
  );
}
