"use client";

import * as React from "react";
import { pluralize } from "@/lib/analysis/text";
import { ExternalLink as ExternalIcon, Info, Search } from "lucide-react";
import { useAnalysis } from "@/components/repo/repo-provider";
import { CoverageNotice } from "@/components/repo/repo-chrome";
import { ActivityCalendar } from "@/components/contributors/activity-calendar";
import { Avatar, PageHeader, Stat } from "@/components/common";
import { ChartCard, OTHER, SERIES } from "@/components/charts/chart-card";
import { HorizontalBars, LinesMonthly, MonthlyBars } from "@/components/charts/lazy";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input, NativeSelect } from "@/components/ui/input";
import { derive, type AuthorStat } from "@/lib/analysis/derive";
import { CATEGORY_LABEL, type Category } from "@/lib/analysis/categorize";
import { duration, fmtDate, monthLabel, num, pct } from "@/lib/format";
import { cn } from "@/lib/utils";

function Profile({ author, months, hasFiles, reported, isDemo }: { author: AuthorStat; months: string[]; hasFiles: boolean; reported: number | null; isDemo: boolean }) {
  const years = React.useMemo(() => {
    const ys = new Set<number>();
    for (const k of author.days.keys()) ys.add(Number(k.slice(0, 4)));
    return [...ys].sort((a, b) => b - a);
  }, [author]);
  // The picked year only applies while the selected author has activity in it.
  const [pickedYear, setYear] = React.useState<number | null>(null);
  const year = pickedYear !== null && years.includes(pickedYear) ? pickedYear : years[0];
  const data = months.filter((m) => m >= monthKeyOf(author.first) && m <= monthKeyOf(author.last)).map((m) => ({ month: m, commits: author.months.get(m) ?? 0 }));
  const files = [...author.files.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 10);
  const cats = (Object.entries(author.categories) as [Category, number][]).sort((a, b) => b[1] - a[1]);
  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardContent className="flex flex-wrap items-center gap-4 pt-5">
          <Avatar src={author.avatar} name={author.display} size={56} />
          <div className="min-w-0 flex-1">
            <h2 className="font-serif text-2xl font-semibold">{author.display}</h2>
            <p className="text-sm text-muted-foreground">
              {author.login && author.name !== author.login ? `${author.name} · ` : ""}
              Active {fmtDate(author.first)} – {fmtDate(author.last)} ({duration(author.last - author.first)})
            </p>
          </div>
          {author.login && !isDemo && (
            <a href={`https://github.com/${encodeURIComponent(author.login)}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
              GitHub profile <ExternalIcon className="size-3.5" />
            </a>
          )}
        </CardContent>
      </Card>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Analyzed commits" value={num(author.commits)} hint={reported !== null ? `GitHub reports ${num(reported)} on the default branch` : undefined} />
        <Stat label="Days with commits" value={num(author.days.size)} />
        <Stat label="First contribution" value={fmtDate(author.first, { month: "short", year: "numeric" })} hint={fmtDate(author.first)} />
        <Stat label="Latest contribution" value={fmtDate(author.last, { month: "short", year: "numeric" })} hint={fmtDate(author.last)} />
      </div>
      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <CardTitle className="text-base">Activity calendar</CardTitle>
          {years.length > 1 && (
            <NativeSelect aria-label="Year" value={year} onChange={(e) => setYear(Number(e.target.value))} className="h-8">
              {years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </NativeSelect>
          )}
        </CardHeader>
        <CardContent>{year ? <ActivityCalendar days={author.days} year={year} /> : null}</CardContent>
      </Card>
      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard title="Contribution timeline" description="Commits per month" table={{ columns: ["Month", "Commits"], rows: data.map((d) => [monthLabel(d.month), d.commits]) }} height={220}>
          <MonthlyBars data={data} color={SERIES[1]} />
        </ChartCard>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Kinds of change</CardTitle>
            <p className="text-xs text-muted-foreground">From commit messages, so treat as approximate.</p>
          </CardHeader>
          <CardContent>
            <ul className="space-y-1.5 text-sm">
              {cats.slice(0, 8).map(([c, n]) => (
                <li key={c} className="flex items-center gap-2">
                  <span className="w-28 shrink-0 text-muted-foreground">{CATEGORY_LABEL[c]}</span>
                  <span className="h-2 rounded-full bg-secondary" style={{ width: `${(n / author.commits) * 100}%`, minWidth: 4 }} />
                  <span className="tabular-nums">{n}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Frequently edited files</CardTitle>
          <p className="text-xs text-muted-foreground">{hasFiles ? "Based only on commits whose file lists were fetched." : "File lists were not fetched for this analysis. Increase “Changed-file depth” in Settings."}</p>
        </CardHeader>
        <CardContent>
          {files.length ? (
            <ul className="divide-y divide-border">
              {files.map(([f, n]) => (
                <li key={f} className="flex items-center justify-between gap-3 py-1.5 text-sm">
                  <span className="truncate font-mono text-xs">{f}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">{pluralize(n, "commit")}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">No file data for this contributor.</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function monthKeyOf(t: number) {
  const d = new Date(t);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function ContributorsView() {
  const a = useAnalysis();
  const d = derive(a);
  const [selected, setSelected] = React.useState(d.authors[0]?.key ?? "");
  const [filter, setFilter] = React.useState("");
  const [compare, setCompare] = React.useState<string[]>(() => d.authors.slice(0, 3).map((x) => x.key));
  const reported = new Map(a.contributors.map((c) => [c.login.toLowerCase(), c.contributions]));
  const author = d.authors.find((x) => x.key === selected) ?? d.authors[0];
  const months = d.months.map((m) => m.month);
  const total = d.main.length;

  const top = d.authors.slice(0, 10);
  const restCount = d.authors.slice(10).reduce((s, x) => s + x.commits, 0);
  const dist = [...top.map((x) => ({ name: x.display, value: x.commits })), ...(restCount ? [{ name: `${d.authors.length - 10} others`, value: restCount, color: OTHER }] : [])];
  let cum = 0;
  let half = 0;
  for (const x of d.authors) {
    cum += x.commits;
    half++;
    if (cum >= total / 2) break;
  }

  const compareSeries = compare.map((k) => d.authors.find((x) => x.key === k)).filter(Boolean) as AuthorStat[];
  const compareData = months.map((m) => {
    const row: { month: string; [k: string]: number | string } = { month: m };
    compareSeries.forEach((x, i) => (row[`c${i}`] = x.months.get(m) ?? 0));
    return row;
  });

  const shown = d.authors.filter((x) => !filter || x.display.toLowerCase().includes(filter.toLowerCase()) || x.name.toLowerCase().includes(filter.toLowerCase()));

  return (
    <div>
      <PageHeader eyebrow="Contributors" title="The people behind the commits" description={`${pluralize(d.authors.length, "author")} ${d.authors.length === 1 ? "appears" : "appear"} in ${pluralize(total, "analyzed commit")}${a.contributors.length ? `; GitHub lists ${num(a.contributors.length)}${a.coverage.contributorsComplete ? "" : "+"} contributors on the default branch` : ""}.`} />
      <div className="mb-6 flex gap-3 rounded-xl border border-border bg-subtle px-4 py-3 text-sm">
        <Info className="mt-0.5 size-4 shrink-0 text-secondary" />
        <p className="text-muted-foreground">
          Commit counts show <strong className="font-medium text-foreground">participation in this history</strong>, not skill, productivity or impact. One commit can be a typo fix or a month of design work, squash merges hide co-authors, and reviews, issues and mentoring don&apos;t appear here at all.
        </p>
      </div>
      <CoverageNotice className="mb-6" />

      <div className="grid gap-6 lg:grid-cols-[300px_minmax(0,1fr)]">
        <aside>
          <div className="relative mb-2">
            <Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filter people" className="pl-8" aria-label="Filter contributors" />
          </div>
          <ul className="max-h-[70dvh] space-y-0.5 overflow-auto rounded-xl border border-border bg-card p-1.5 shadow-soft" role="listbox" aria-label="Contributors">
            {shown.map((x) => (
              <li key={x.key} role="option" aria-selected={x.key === author?.key}>
                <button type="button" onClick={() => setSelected(x.key)} className={cn("flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-sm transition-colors", x.key === author?.key ? "bg-primary-soft" : "hover:bg-accent")}>
                  <Avatar src={x.avatar} name={x.display} size={26} />
                  <span className="min-w-0 flex-1 truncate">{x.display}</span>
                  <span className="text-xs tabular-nums text-muted-foreground">{num(x.commits)}</span>
                </button>
              </li>
            ))}
          </ul>
        </aside>
        <div className="min-w-0">{author ? <Profile author={author} months={months} hasFiles={d.hasFileDetails} reported={author.login ? (reported.get(author.login.toLowerCase()) ?? null) : null} isDemo={a.scope === "demo"} /> : <p>No contributors.</p>}</div>
      </div>

      <div className="mt-10 grid gap-4 xl:grid-cols-2">
        <ChartCard
          title="Compare contributors"
          description="Commits per month, up to four people"
          table={{ columns: ["Month", ...compareSeries.map((x) => x.display)], rows: compareData.map((r) => [monthLabel(r.month as string), ...compareSeries.map((_, i) => Number(r[`c${i}`]))]) }}
          footer={
            <div className="flex flex-wrap items-center gap-2">
              {compareSeries.map((x, i) => (
                <Badge key={x.key} variant="outline" className="gap-1.5">
                  <span className="size-2 rounded-full" style={{ background: SERIES[i] }} />
                  {x.display}
                  <button type="button" aria-label={`Remove ${x.display}`} onClick={() => setCompare((c) => c.filter((k) => k !== x.key))} className="ml-0.5 hover:text-foreground">
                    ×
                  </button>
                </Badge>
              ))}
              {compare.length < 4 && (
                <NativeSelect aria-label="Add contributor to comparison" value="" onChange={(e) => e.target.value && setCompare((c) => [...c, e.target.value])} className="h-7 text-xs">
                  <option value="">Add person…</option>
                  {d.authors.filter((x) => !compare.includes(x.key)).slice(0, 100).map((x) => (
                    <option key={x.key} value={x.key}>
                      {x.display}
                    </option>
                  ))}
                </NativeSelect>
              )}
            </div>
          }
        >
          <LinesMonthly data={compareData} series={compareSeries.map((x, i) => ({ key: `c${i}`, name: x.display, color: SERIES[i] }))} />
        </ChartCard>
        <ChartCard
          title="Contribution distribution"
          description={total ? `Top author: ${pct((d.authors[0]?.commits ?? 0) / total)} of commits. ${half} ${half === 1 ? "person accounts" : "people account"} for half of them.` : undefined}
          table={{ columns: ["Author", "Commits", "Share"], rows: dist.map((x) => [x.name, x.value, pct(x.value / Math.max(total, 1), 1)]) }}
          height={Math.max(220, dist.length * 26)}
        >
          <HorizontalBars data={dist} color={SERIES[0]} />
        </ChartCard>
      </div>
    </div>
  );
}
