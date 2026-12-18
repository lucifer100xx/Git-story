"use client";

import * as React from "react";
import { pluralize } from "@/lib/analysis/text";
import { useNow } from "@/lib/hooks";
import Link from "next/link";
import { ArrowRight, BookOpenText, CalendarClock, CircleDot, GitBranch, GitCommitHorizontal, GitFork, History, Scale, Star, Tag, Users } from "lucide-react";
import { useAnalysis, useRepo } from "@/components/repo/repo-provider";
import { CoverageNotice } from "@/components/repo/repo-chrome";
import { Avatar, ExternalLink, Stat } from "@/components/common";
import { ChartCard, OTHER, SERIES } from "@/components/charts/chart-card";
import { HorizontalBars, MonthlyBars, StackedMonthly } from "@/components/charts/lazy";
import { LanguageBar } from "@/components/charts/language-bar";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { derive } from "@/lib/analysis/derive";
import { recentActivity } from "@/lib/analysis/story";
import { CATEGORY_LABEL, type Category } from "@/lib/analysis/categorize";
import { ago, compact, duration, fmtDate, monthLabel, num } from "@/lib/format";

export function repoBase(owner: string, repo: string) {
  return `/r/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
}

function CoverageCard() {
  const a = useAnalysis();
  const c = a.coverage;
  const rows: [string, React.ReactNode, boolean][] = [
    ["Default-branch history", c.complete ? c.commitsFetched === 1 ? "The only commit" : `All ${num(c.commitsFetched)} commits` : `${num(c.commitsFetched)}${c.totalCommits ? ` of ${num(c.totalCommits)}` : ""} commits (limit ${num(c.commitLimit)})`, c.complete],
    ["Other branches", c.branchesTotal <= 1 ? "Only one branch" : `${c.branchesLoaded.length} of ${c.branchesTotal - 1} loaded (recent commits)`, c.branchesTotal <= 1 || c.branchesLoaded.length >= c.branchesTotal - 1],
    ["Line statistics", c.statsSource === "graphql" ? "Every analyzed commit" : c.statsSource === "details" ? pluralize(c.fileDetailCommits, "commit") : "Not available", c.statsSource === "graphql"],
    ["Changed files", c.fileDetailCommits ? `${num(c.fileDetailCommits)} most recent commits` : "Not fetched", c.fileDetailCommits >= c.commitsFetched],
    ["Contributors list", c.contributorsComplete ? "Complete" : "Partial", c.contributorsComplete],
    ["Releases and tags", c.releasesComplete && c.tagsComplete ? "Complete" : "Partial", c.releasesComplete && c.tagsComplete],
    ["File tree", !c.treeAvailable ? "Unavailable" : c.treeTruncated ? "Truncated by GitHub" : "Complete", c.treeAvailable && !c.treeTruncated],
  ];
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Analysis coverage</CardTitle>
        <p className="text-xs text-muted-foreground">What GitStory fetched, so you know how far to trust each view.</p>
      </CardHeader>
      <CardContent>
        <dl className="divide-y divide-border text-sm">
          {rows.map(([k, v, ok]) => (
            <div key={k} className="flex items-center justify-between gap-3 py-2">
              <dt className="flex items-center gap-2 text-muted-foreground">
                <CircleDot className={ok ? "size-3 text-success" : "size-3 text-warning"} aria-label={ok ? "complete" : "partial"} />
                {k}
              </dt>
              <dd className="text-right font-medium">{v}</dd>
            </div>
          ))}
        </dl>
      </CardContent>
    </Card>
  );
}

export function OverviewView() {
  const a = useAnalysis();
  const now = useNow();
  const { owner, repo } = useRepo();
  const d = derive(a);
  const base = repoBase(owner, repo);
  const recent = React.useMemo(() => recentActivity(d), [d]);
  const r = a.repo;
  const created = Date.parse(r.createdAt);

  const monthly = d.months.map((m) => ({ month: m.month, commits: m.commits }));
  const topAuthors = d.authors.slice(0, 5);
  const authorSeries = topAuthors.map((x, i) => ({ key: `a${i}`, name: x.display, color: SERIES[i] }));
  const contributorMonthly = d.months.map((m) => {
    const row: { month: string; [k: string]: number | string } = { month: m.month };
    let rest = m.commits;
    topAuthors.forEach((x, i) => {
      const n = x.months.get(m.month) ?? 0;
      row[`a${i}`] = n;
      rest -= n;
    });
    row.other = rest;
    return row;
  });
  if (d.authors.length > 5) authorSeries.push({ key: "other", name: `Others (${d.authors.length - 5})`, color: OTHER });

  const cats = (Object.entries(d.categoryCounts) as [Category, number][]).sort((x, y) => y[1] - x[1]).map(([k, v]) => ({ name: CATEGORY_LABEL[k], value: v }));
  const latestRelease = [...a.releases].sort((x, y) => Date.parse(y.publishedAt ?? y.createdAt) - Date.parse(x.publishedAt ?? x.createdAt))[0];

  return (
    <div className="flex flex-col gap-8">
      <section className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary">Overview</p>
          <h1 className="mt-1 font-serif text-3xl font-semibold tracking-tight sm:text-[2.1rem]">{r.name}</h1>
          {r.description && <p className="mt-2 font-serif text-xl leading-snug text-pretty text-muted-foreground sm:text-2xl">{r.description}</p>}
          <div className="mt-3 flex flex-wrap gap-1.5">
            {r.license && (
              <Badge variant="outline">
                <Scale /> {r.license}
              </Badge>
            )}
            {r.topics.slice(0, 8).map((t) => (
              <Badge key={t} variant="secondary">
                {t}
              </Badge>
            ))}
          </div>
          <div className="mt-5 rounded-xl border border-border bg-card p-4 shadow-soft">
            <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <History className="size-3.5" /> Recent activity
            </p>
            <p className="mt-1.5 text-[15px]">{recent.summary}</p>
            <Button asChild variant="link" className="mt-1 h-auto">
              <Link href={`${base}/story`}>
                <BookOpenText /> Read the full story <ArrowRight />
              </Link>
            </Button>
          </div>
        </div>
        <CoverageCard />
      </section>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        <Stat label="Stars" icon={Star} value={compact(r.stars)} />
        <Stat label="Forks" icon={GitFork} value={compact(r.forks)} />
        <Stat label="Open issues & PRs" icon={CircleDot} value={compact(r.openIssues)} hint="GitHub counts both" />
        <Stat label="Repository age" icon={CalendarClock} value={Number.isFinite(created) ? duration(now - created) : "—"} hint={`Created ${fmtDate(created)}`} />
        <Stat
          label="Commits"
          icon={GitCommitHorizontal}
          value={a.coverage.totalCommits !== null ? compact(a.coverage.totalCommits) : `${compact(a.coverage.commitsFetched)}+`}
          hint={a.coverage.complete ? "All analyzed" : `${num(a.coverage.commitsFetched)} analyzed`}
        />
        <Stat label="Contributors" icon={Users} value={a.contributors.length ? `${compact(a.contributors.length)}${a.coverage.contributorsComplete ? "" : "+"}` : compact(d.authors.length)} hint={`${pluralize(d.authors.length, "author")} in analyzed history`} />
        <Stat label="Branches" icon={GitBranch} value={`${num(a.branches.length)}${a.coverage.branchesComplete ? "" : "+"}`} />
        <Stat label="Releases" icon={Tag} value={`${num(a.releases.length)}${a.coverage.releasesComplete ? "" : "+"}`} hint={`${num(a.tags.length)} tags`} />
        <Stat label="Latest commit" icon={History} value={d.last ? ago(d.last.time) : "—"} hint={d.last ? fmtDate(d.last.time) : undefined} className="col-span-2 sm:col-span-1 xl:col-span-2" />
        <Stat label="Latest release" icon={Tag} value={latestRelease ? latestRelease.tagName : "None"} hint={latestRelease ? fmtDate(latestRelease.publishedAt ?? latestRelease.createdAt) : undefined} className="col-span-2 sm:col-span-2" />
      </section>

      <CoverageNotice />

      <section className="grid gap-4 xl:grid-cols-3">
        <ChartCard
          className="xl:col-span-2"
          title="Commit activity"
          description={`Commits per month on ${r.defaultBranch}${a.coverage.complete ? "" : " (analyzed history only)"}`}
          table={{ columns: ["Month", "Commits"], rows: monthly.map((m) => [monthLabel(m.month), m.commits]) }}
        >
          {monthly.length ? <MonthlyBars data={monthly} /> : <p className="text-sm text-muted-foreground">No commits.</p>}
        </ChartCard>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Languages</CardTitle>
          </CardHeader>
          <CardContent>
            <LanguageBar languages={a.languages} />
          </CardContent>
        </Card>
        <ChartCard
          className="xl:col-span-2"
          title="Contributor activity"
          description="Commits per month by the five most active authors in the analyzed history"
          table={{ columns: ["Month", ...authorSeries.map((s) => s.name)], rows: contributorMonthly.map((row) => [monthLabel(row.month as string), ...authorSeries.map((s) => Number(row[s.key] ?? 0))]) }}
          footer={
            <ul className="flex flex-wrap gap-x-4 gap-y-1">
              {authorSeries.map((s) => (
                <li key={s.key} className="flex items-center gap-1.5">
                  <span className="size-2.5 rounded-sm" style={{ background: s.color }} />
                  {s.name}
                </li>
              ))}
            </ul>
          }
        >
          {contributorMonthly.length ? <StackedMonthly data={contributorMonthly} series={authorSeries} /> : null}
        </ChartCard>
        <ChartCard title="Kinds of change" description="Classified from commit messages with fixed rules" table={{ columns: ["Category", "Commits"], rows: cats.map((c) => [c.name, c.value]) }}>
          <HorizontalBars data={cats.slice(0, 9)} color={SERIES[1]} />
        </ChartCard>
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle className="text-base">Latest commits</CardTitle>
            <Button asChild variant="ghost" size="sm">
              <Link href={`${base}/timeline`}>
                Timeline <ArrowRight />
              </Link>
            </Button>
          </CardHeader>
          <CardContent>
            <ul className="divide-y divide-border">
              {d.main.slice(0, 6).map((c) => (
                <li key={c.sha} className="flex items-start gap-3 py-2.5">
                  <Avatar src={c.authorAvatar} name={c.authorDisplay} size={26} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{c.subject || "(no message)"}</p>
                    <p className="text-xs text-muted-foreground">
                      {c.authorDisplay} · {ago(c.time)} ·{" "}
                      <ExternalLink href={c.htmlUrl} className="font-mono">
                        {c.sha.slice(0, 7)}
                      </ExternalLink>
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle className="text-base">Top contributors</CardTitle>
            <Button asChild variant="ghost" size="sm">
              <Link href={`${base}/contributors`}>
                All contributors <ArrowRight />
              </Link>
            </Button>
          </CardHeader>
          <CardContent>
            <ul className="divide-y divide-border">
              {d.authors.slice(0, 6).map((x) => (
                <li key={x.key} className="flex items-center gap-3 py-2.5">
                  <Avatar src={x.avatar} name={x.display} size={26} />
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">{x.display}</span>
                  <span className="text-xs text-muted-foreground">
                    {fmtDate(x.first, { year: "numeric", month: "short" })} – {fmtDate(x.last, { year: "numeric", month: "short" })}
                  </span>
                  <span className="w-20 text-right text-sm tabular-nums">{pluralize(x.commits, "commit")}</span>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-muted-foreground">Commit counts show participation in the analyzed history, not productivity or impact.</p>
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
