"use client";

import * as React from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Line, LineChart, ResponsiveContainer, Tooltip, Treemap, XAxis, YAxis } from "recharts";
import { monthLabel } from "@/lib/format";
import { OTHER, SERIES } from "./chart-card";

/* Charts follow the GitStory dataviz rules: one axis, thin marks, 2px lines, rounded data ends,
   recessive grid, hover tooltips, a legend when there are 2+ series, and colors that follow the
   entity (fixed slot order), never its rank. */

interface TipProps {
  active?: boolean;
  payload?: readonly { dataKey?: unknown; name?: unknown; value?: unknown; color?: string }[];
  label?: unknown;
  labelFormatter?: (l: string) => string;
}

function TooltipBox({ active, payload, label, labelFormatter }: TipProps) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-border bg-popover px-3 py-2 text-xs shadow-lift">
      <p className="mb-1 font-medium">{labelFormatter ? labelFormatter(String(label)) : String(label)}</p>
      {payload.map((p) => (
        <p key={String(p.dataKey)} className="flex items-center gap-2 tabular-nums">
          <span className="inline-block size-2 rounded-full" style={{ background: p.color }} />
          <span className="text-muted-foreground">{String(p.name ?? "")}</span>
          <span className="ml-auto font-medium">{typeof p.value === "number" ? p.value.toLocaleString() : String(p.value ?? "")}</span>
        </p>
      ))}
    </div>
  );
}

const axisProps = { tickLine: false, axisLine: false, fontSize: 11 } as const;

export function MonthlyBars({ data, dataKey = "commits", name = "Commits", color = SERIES[0] }: { data: { month: string; [k: string]: number | string }[]; dataKey?: string; name?: string; color?: string }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 4, right: 4, left: -18, bottom: 0 }} barCategoryGap={data.length > 40 ? 1 : 3}>
        <CartesianGrid vertical={false} strokeDasharray="0" />
        <XAxis dataKey="month" tickFormatter={monthLabel} {...axisProps} minTickGap={24} />
        <YAxis allowDecimals={false} {...axisProps} width={44} />
        <Tooltip content={(p) => <TooltipBox active={p.active} payload={p.payload} label={p.label} labelFormatter={monthLabel} />} />
        <Bar dataKey={dataKey} name={name} fill={color} radius={[4, 4, 0, 0]} maxBarSize={28} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function StackedMonthly({ data, series }: { data: { month: string; [k: string]: number | string }[]; series: { key: string; name: string; color?: string }[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 4, right: 4, left: -18, bottom: 0 }} barCategoryGap={data.length > 40 ? 1 : 3}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="month" tickFormatter={monthLabel} {...axisProps} minTickGap={24} />
        <YAxis allowDecimals={false} {...axisProps} width={44} />
        <Tooltip content={(p) => <TooltipBox active={p.active} payload={p.payload} label={p.label} labelFormatter={monthLabel} />} />
        {series.map((s, i) => (
          <Bar key={s.key} dataKey={s.key} name={s.name} stackId="a" fill={s.color ?? SERIES[i] ?? OTHER} stroke="var(--card)" strokeWidth={1} radius={i === series.length - 1 ? [3, 3, 0, 0] : 0} maxBarSize={28} />
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}

export function LinesMonthly({ data, series }: { data: { month: string; [k: string]: number | string }[]; series: { key: string; name: string; color?: string }[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={data} margin={{ top: 6, right: 8, left: -18, bottom: 0 }}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="month" tickFormatter={monthLabel} {...axisProps} minTickGap={24} />
        <YAxis allowDecimals={false} {...axisProps} width={44} />
        <Tooltip content={(p) => <TooltipBox active={p.active} payload={p.payload} label={p.label} labelFormatter={monthLabel} />} />
        {series.map((s, i) => (
          <Line key={s.key} type="monotone" dataKey={s.key} name={s.name} stroke={s.color ?? SERIES[i]} strokeWidth={2} dot={false} activeDot={{ r: 4, strokeWidth: 2, stroke: "var(--card)" }} />
        ))}
      </LineChart>
    </ResponsiveContainer>
  );
}

export function AreaMonthly({ data, dataKey, name, color = SERIES[1] }: { data: { month: string; [k: string]: number | string }[]; dataKey: string; name: string; color?: string }) {
  const id = React.useId().replace(/:/g, "");
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={data} margin={{ top: 6, right: 8, left: -18, bottom: 0 }}>
        <defs>
          <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity={0.25} />
            <stop offset="100%" stopColor={color} stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="month" tickFormatter={monthLabel} {...axisProps} minTickGap={24} />
        <YAxis allowDecimals={false} {...axisProps} width={52} />
        <Tooltip content={(p) => <TooltipBox active={p.active} payload={p.payload} label={p.label} labelFormatter={monthLabel} />} />
        <Area type="monotone" dataKey={dataKey} name={name} stroke={color} strokeWidth={2} fill={`url(#${id})`} />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function HorizontalBars({ data, color = SERIES[0], valueLabel = "Commits" }: { data: { name: string; value: number; color?: string }[]; color?: string; valueLabel?: string }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} layout="vertical" margin={{ top: 0, right: 16, left: 0, bottom: 0 }} barCategoryGap={4}>
        <XAxis type="number" hide allowDecimals={false} />
        <YAxis type="category" dataKey="name" {...axisProps} width={110} tickFormatter={(v: string) => (v.length > 16 ? `${v.slice(0, 15)}…` : v)} />
        <Tooltip content={(p) => <TooltipBox active={p.active} payload={p.payload} label={p.label} />} cursor={{ fill: "color-mix(in srgb, var(--foreground) 5%, transparent)" }} />
        <Bar dataKey="value" name={valueLabel} fill={color} radius={[0, 4, 4, 0]} maxBarSize={18}>
          {data.map((d) => (
            <Cell key={d.name} fill={d.color ?? color} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

const HEAT = ["var(--heat-1)", "var(--heat-2)", "var(--heat-3)", "var(--heat-4)"];

interface TreemapItem {
  name: string;
  size: number;
  commits: number;
  [k: string]: unknown;
}

/** Directory treemap: area = files changed, color = how often they changed (one sequential hue). */
export function FileTreemap({ data, max, onSelect }: { data: TreemapItem[]; max: number; onSelect?: (name: string) => void }) {
  const step = (n: number) => Math.min(3, Math.floor((n / Math.max(max, 1)) * 3.999));
  return (
    <ResponsiveContainer width="100%" height="100%">
      <Treemap
        data={data}
        dataKey="size"
        isAnimationActive={false}
        stroke="var(--card)"
        onClick={(node) => onSelect?.(String((node as { name?: string }).name ?? ""))}
        content={(props: { x?: number; y?: number; width?: number; height?: number; name?: string; commits?: number; depth?: number }) => {
          const { x = 0, y = 0, width = 0, height = 0, name = "", commits = 0, depth = 1 } = props;
          if (depth !== 1) return <g />;
          const i = step(commits);
          const ink = `var(--heat-ink-${i + 1})`;
          return (
            <g style={{ cursor: onSelect ? "pointer" : undefined }}>
              <rect x={x} y={y} width={width} height={height} rx={4} fill={HEAT[i]} stroke="var(--card)" strokeWidth={2} />
              {width > 60 && height > 28 && (
                <>
                  <text x={x + 8} y={y + 18} fontSize={12} fill={ink} stroke="none" fontWeight={500}>
                    {name.length > width / 7 ? `${name.slice(0, Math.max(3, Math.floor(width / 7) - 1))}…` : name}
                  </text>
                  <text x={x + 8} y={y + 33} fontSize={11} fill={ink} stroke="none" opacity={0.8}>
                    {commits} changes
                  </text>
                </>
              )}
              <title>{`${name}: ${commits} file changes`}</title>
            </g>
          );
        }}
      />
    </ResponsiveContainer>
  );
}
