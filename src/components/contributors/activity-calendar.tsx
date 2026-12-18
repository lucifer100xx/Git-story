"use client";

import * as React from "react";
import { pluralize } from "@/lib/analysis/text";

const CELL = 11;
const GAP = 3;
const HEAT = ["var(--heat-0)", "var(--heat-1)", "var(--heat-2)", "var(--heat-3)", "var(--heat-4)"];

/** Year calendar of commit counts per day (UTC). Magnitude uses one sequential hue. */
export function ActivityCalendar({ days, year }: { days: Map<string, number>; year: number }) {
  const start = Date.UTC(year, 0, 1);
  const end = Date.UTC(year, 11, 31);
  const startDow = new Date(start).getUTCDay();
  const cells: { key: string; x: number; y: number; n: number }[] = [];
  let max = 0;
  for (let t = start, i = 0; t <= end; t += 86_400_000, i++) {
    const key = new Date(t).toISOString().slice(0, 10);
    const n = days.get(key) ?? 0;
    max = Math.max(max, n);
    const idx = i + startDow;
    cells.push({ key, x: Math.floor(idx / 7), y: idx % 7, n });
  }
  const level = (n: number) => (n === 0 ? 0 : max <= 1 ? 4 : Math.min(4, 1 + Math.floor(((n - 1) / max) * 4)));
  const weeks = Math.max(...cells.map((c) => c.x)) + 1;
  const width = weeks * (CELL + GAP) + 24;
  const total = cells.reduce((s, c) => s + c.n, 0);
  const months = Array.from({ length: 12 }, (_, m) => {
    const t = Date.UTC(year, m, 1);
    const idx = Math.round((t - start) / 86_400_000) + startDow;
    return { m, x: Math.floor(idx / 7) };
  });
  return (
    <div className="overflow-x-auto">
      <svg width={width} height={7 * (CELL + GAP) + 20} role="img" aria-label={`${pluralize(total, "commit")} in ${year}`} className="block">
        {months.map(({ m, x }) => (
          <text key={m} x={24 + x * (CELL + GAP)} y={10} fontSize={10} fill="var(--muted-foreground)">
            {new Date(Date.UTC(year, m, 1)).toLocaleDateString("en-US", { month: "short", timeZone: "UTC" })}
          </text>
        ))}
        {["Mon", "Wed", "Fri"].map((d, i) => (
          <text key={d} x={0} y={18 + (1 + i * 2) * (CELL + GAP) + CELL - 2} fontSize={9} fill="var(--muted-foreground)">
            {d}
          </text>
        ))}
        {cells.map((c) => (
          <rect key={c.key} x={24 + c.x * (CELL + GAP)} y={16 + c.y * (CELL + GAP)} width={CELL} height={CELL} rx={2.5} fill={HEAT[level(c.n)]}>
            <title>{`${c.n} commit${c.n === 1 ? "" : "s"} on ${c.key}`}</title>
          </rect>
        ))}
      </svg>
      <div className="mt-1 flex items-center gap-1.5 text-[11px] text-muted-foreground">
        <span>{pluralize(total, "commit")} in {year}</span>
        <span className="ml-auto">Less</span>
        {HEAT.map((h) => (
          <span key={h} className="inline-block size-2.5 rounded-sm" style={{ background: h }} />
        ))}
        <span>More</span>
      </div>
    </div>
  );
}
