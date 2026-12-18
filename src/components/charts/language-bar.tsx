import { pct } from "@/lib/format";
import { OTHER, SERIES } from "./chart-card";

/** Language share as a single segmented bar with a labelled legend (identity never by color alone). */
export function LanguageBar({ languages, max = 5 }: { languages: Record<string, number>; max?: number }) {
  const entries = Object.entries(languages).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const total = entries.reduce((s, [, v]) => s + v, 0);
  if (!total) return <p className="text-sm text-muted-foreground">GitHub reports no language data for this repository.</p>;
  const top = entries.slice(0, max).map(([name, v], i) => ({ name, share: v / total, color: SERIES[i] }));
  const rest = entries.slice(max).reduce((s, [, v]) => s + v, 0);
  if (rest > 0) top.push({ name: `Other (${entries.length - max})`, share: rest / total, color: OTHER });
  return (
    <div>
      <div className="flex h-3 w-full gap-[2px] overflow-hidden rounded-full" role="img" aria-label={top.map((t) => `${t.name} ${pct(t.share, 1)}`).join(", ")}>
        {top.map((t) => (
          <div key={t.name} style={{ width: `${Math.max(t.share * 100, 0.8)}%`, background: t.color }} title={`${t.name} ${pct(t.share, 1)}`} />
        ))}
      </div>
      <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm">
        {top.map((t) => (
          <li key={t.name} className="flex items-center gap-2">
            <span className="size-2.5 shrink-0 rounded-full" style={{ background: t.color }} />
            <span className="truncate">{t.name}</span>
            <span className="ml-auto tabular-nums text-muted-foreground">{pct(t.share, 1)}</span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-muted-foreground">Bytes of code per language as reported by GitHub Linguist.</p>
    </div>
  );
}
