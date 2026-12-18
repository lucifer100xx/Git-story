"use client";

import * as React from "react";
import Link from "next/link";
import { buildDemoAnalysis } from "@/lib/demo/demo-data";
import { layoutGraph } from "@/lib/analysis/graph";
import { subjectOf } from "@/lib/analysis/text";
import { fmtDate } from "@/lib/format";
import { SERIES } from "@/components/charts/chart-card";

const ROW = 30;
const LANE = 22;

/** Interactive preview of a real commit-graph layout, computed from the bundled demo repository. */
export function GitPreview() {
  const data = React.useMemo(() => {
    const demo = buildDemoAnalysis();
    const sorted = [...demo.commits].sort((a, b) => Date.parse(b.committerDate) - Date.parse(a.committerDate)).slice(0, 13);
    const layout = layoutGraph(sorted);
    const tags = new Map(demo.tags.map((t) => [t.sha, t.name]));
    const bySha = new Map(sorted.map((c) => [c.sha, c]));
    return { layout, tags, bySha };
  }, []);
  const [hover, setHover] = React.useState<string | null>(data.layout.nodes[0]?.sha ?? null);
  const { layout, tags, bySha } = data;
  const width = Math.max(layout.laneCount, 1) * LANE + 16;
  const height = layout.nodes.length * ROW + 10;
  const x = (lane: number) => 12 + lane * LANE;
  const y = (row: number) => 16 + row * ROW;
  const color = (lane: number) => SERIES[lane % SERIES.length];

  return (
    <div className="rounded-2xl border border-border bg-card p-4 shadow-lift">
      <div className="mb-3 flex items-center justify-between text-xs text-muted-foreground">
        <span className="font-medium text-foreground">aurora-notes · main</span>
        <span className="rounded-full bg-warning-soft px-2 py-0.5 text-warning">Demo data</span>
      </div>
      <div className="flex gap-3 overflow-hidden">
        <svg width={width} height={height} className="shrink-0" role="img" aria-label="Commit graph preview">
          {layout.edges.map((e) => {
            const x1 = x(e.fromLane);
            const y1 = y(e.fromRow);
            const x2 = x(e.toLane);
            const y2 = y(e.toRow);
            const path = x1 === x2 ? `M${x1},${y1} L${x2},${y2}` : `M${x1},${y1} C${x1},${y1 + ROW * 0.8} ${x2},${y1 + ROW * 0.2} ${x2},${y1 + ROW} L${x2},${y2}`;
            return <path key={`${e.from}-${e.to}`} d={path} stroke={color(e.merge ? e.toLane : e.fromLane)} strokeWidth={2} fill="none" />;
          })}
          {layout.nodes.filter((n) => n.truncated).map((n) => (
            <path key={`t-${n.sha}`} d={`M${x(n.lane)},${y(n.row)} L${x(n.lane)},${height}`} stroke={color(n.lane)} strokeWidth={2} strokeDasharray="2 4" />
          ))}
          {layout.nodes.map((n) => (
            <circle
              key={n.sha}
              cx={x(n.lane)}
              cy={y(n.row)}
              r={hover === n.sha ? 6.5 : n.isMerge ? 5.5 : 4.5}
              fill={n.isMerge ? "var(--card)" : color(n.lane)}
              stroke={color(n.lane)}
              strokeWidth={2}
              className="cursor-pointer transition-all"
              onMouseEnter={() => setHover(n.sha)}
            />
          ))}
        </svg>
        <ul className="min-w-0 flex-1" style={{ marginTop: 4 }}>
          {layout.nodes.map((n) => {
            const c = bySha.get(n.sha)!;
            return (
              <li key={n.sha} style={{ height: ROW }}>
                <button
                  type="button"
                  onMouseEnter={() => setHover(n.sha)}
                  onFocus={() => setHover(n.sha)}
                  className={`flex w-full items-center gap-2 truncate rounded-md px-1.5 py-1 text-left text-[13px] transition-colors ${hover === n.sha ? "bg-accent" : ""}`}
                >
                  <span className="truncate">{subjectOf(c.message)}</span>
                  {tags.get(n.sha) && <span className="shrink-0 rounded bg-primary-soft px-1.5 text-[10px] font-medium text-primary">{tags.get(n.sha)}</span>}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
      {hover && bySha.get(hover) && (
        <div className="mt-3 flex items-center justify-between gap-3 border-t border-border pt-3 text-xs text-muted-foreground">
          <span className="truncate">
            {bySha.get(hover)!.authorName} · {fmtDate(bySha.get(hover)!.date)} · <span className="font-mono">{hover.slice(0, 7)}</span>
          </span>
          <Link href="/r/_demo/aurora-notes/graph" className="shrink-0 font-medium text-primary hover:underline">
            Open graph →
          </Link>
        </div>
      )}
    </div>
  );
}
