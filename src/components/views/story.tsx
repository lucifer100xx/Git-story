"use client";

import * as React from "react";
import Link from "next/link";
import { Coffee, Flag, GitCommitHorizontal, GitMerge, Milestone as MilestoneIcon, Presentation, Rocket, Sparkles, Tag, TrendingDown, TrendingUp, Users } from "lucide-react";
import { useAnalysis, useRepo } from "@/components/repo/repo-provider";
import { CoverageNotice } from "@/components/repo/repo-chrome";
import { Avatar, ExternalLink, InferredBadge, PageHeader, SectionTitle } from "@/components/common";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SERIES, OTHER } from "@/components/charts/chart-card";
import { derive } from "@/lib/analysis/derive";
import { buildStoryFromDerived, type Chapter, type Milestone } from "@/lib/analysis/story";
import { CATEGORY_LABEL, type Category } from "@/lib/analysis/categorize";
import { duration, fmtDate, fmtMonth, num } from "@/lib/format";
import { cn } from "@/lib/utils";
import { repoBase } from "./overview";

const THEME_LABEL: Record<Chapter["theme"], string> = {
  origin: "Origin",
  feature: "Feature work",
  fix: "Bug fixing",
  refactor: "Refactoring",
  docs: "Documentation",
  test: "Testing",
  maintenance: "Maintenance",
  mixed: "Mixed work",
};

const CAT_ORDER: Category[] = ["feature", "fix", "refactor", "docs", "test"];

export function CategoryStrip({ categories, total }: { categories: Partial<Record<Category, number>>; total: number }) {
  const parts = CAT_ORDER.map((c, i) => ({ c, n: categories[c] ?? 0, color: SERIES[i] }));
  const rest = total - parts.reduce((s, p) => s + p.n, 0);
  const all = [...parts, { c: "other" as Category, n: rest, color: OTHER }].filter((p) => p.n > 0);
  return (
    <div>
      <div className="flex h-2 w-full gap-[2px] overflow-hidden rounded-full" role="img" aria-label={all.map((p) => `${p.c === "other" ? "Other" : CATEGORY_LABEL[p.c]} ${p.n}`).join(", ")}>
        {all.map((p) => (
          <div key={p.c} style={{ width: `${(p.n / total) * 100}%`, background: p.color }} />
        ))}
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
        {all.map((p) => (
          <li key={p.c} className="flex items-center gap-1.5">
            <span className="size-2 rounded-sm" style={{ background: p.color }} />
            {p.c === "other" ? "Other, merges, chores" : CATEGORY_LABEL[p.c]} {num(p.n)}
          </li>
        ))}
      </ul>
    </div>
  );
}

function ChapterCard({ ch, index }: { ch: Chapter; index: number }) {
  return (
    <article id={ch.id} className="scroll-mt-24 rounded-2xl border border-border bg-card p-5 shadow-soft sm:p-7">
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <span className="font-semibold uppercase tracking-wider text-primary">Chapter {index + 1}</span>
        <span>·</span>
        <time>{fmtDate(ch.start)}</time>
        <span>→</span>
        <time>{fmtDate(ch.end)}</time>
        <Badge variant={ch.theme === "origin" ? "default" : "muted"}>{THEME_LABEL[ch.theme]}</Badge>
        {ch.themeInferred && <InferredBadge why={`Theme chosen from the mix of commit categories. ${Math.round(ch.keywordShare * 100)}% of these commits were classified by keywords alone.`} />}
        {ch.isRecent && <Badge variant="secondary">Recent</Badge>}
      </div>
      <h3 className="mt-2 font-serif text-2xl font-semibold tracking-tight text-balance">{ch.title}</h3>
      <div className="mt-3 space-y-1.5 text-[15px] leading-relaxed text-foreground/90">
        {ch.summary.map((s) => (
          <p key={s}>{s}</p>
        ))}
      </div>
      <div className="mt-5 grid gap-5 md:grid-cols-2">
        <div className="min-w-0">
          <p className="mb-2 text-xs font-medium text-muted-foreground">What kind of work (by commit message)</p>
          <CategoryStrip categories={ch.categories} total={ch.commitCount} />
          {ch.areas.length > 0 && (
            <div className="mt-4">
              <p className="mb-1.5 text-xs font-medium text-muted-foreground">{ch.areas[0].source === "files" ? "Most-touched areas" : "Common commit scopes"}</p>
              <div className="flex flex-wrap gap-1.5">
                {ch.areas.map((a) => (
                  <Badge key={a.name} variant="outline" className="font-mono">
                    {a.name === "(root)" ? "root files" : a.name} · {a.count}
                  </Badge>
                ))}
              </div>
            </div>
          )}
          <div className="mt-4">
            <p className="mb-1.5 text-xs font-medium text-muted-foreground">Authors</p>
            <div className="flex flex-wrap items-center gap-2">
              {ch.authors.slice(0, 8).map((a) => (
                <span key={a.key} className="inline-flex items-center gap-1.5 rounded-full bg-muted py-0.5 pl-0.5 pr-2 text-xs">
                  <Avatar src={a.avatar} name={a.display} size={20} />
                  {a.display} <span className="text-muted-foreground">{a.commits}</span>
                </span>
              ))}
              {ch.authors.length > 8 && <span className="text-xs text-muted-foreground">+{ch.authors.length - 8} more</span>}
            </div>
          </div>
        </div>
        <div className="min-w-0">
          <p className="mb-2 text-xs font-medium text-muted-foreground">Evidence from the history</p>
          <ul className="space-y-2">
            {ch.evidence.map((e) => (
              <li key={e.sha} className="flex gap-2.5 text-sm">
                <GitCommitHorizontal className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                <div className="min-w-0">
                  <p className="truncate font-medium">{e.subject || "(no message)"}</p>
                  <p className="text-xs text-muted-foreground">
                    {e.reason} ·{" "}
                    <ExternalLink href={e.htmlUrl} className="font-mono">
                      {e.sha.slice(0, 7)}
                    </ExternalLink>
                  </p>
                </div>
              </li>
            ))}
          </ul>
          {ch.releases.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-1.5">
              {ch.releases.map((r) => (
                <Badge key={r.name} variant="default">
                  <Tag /> {r.name}
                </Badge>
              ))}
            </div>
          )}
        </div>
      </div>
    </article>
  );
}

const MILESTONE_ICON: Record<Milestone["kind"], React.ComponentType<{ className?: string }>> = {
  origin: Flag,
  created: Sparkles,
  release: Tag,
  "major-release": Rocket,
  merge: GitMerge,
  contributors: Users,
  commits: GitCommitHorizontal,
  peak: TrendingUp,
  largest: MilestoneIcon,
  inactive: Coffee,
  refactor: MilestoneIcon,
  stabilization: MilestoneIcon,
  latest: Flag,
};

export function MilestoneList({ milestones }: { milestones: Milestone[] }) {
  return (
    <ol className="relative ml-3 border-l border-border">
      {milestones.map((m) => {
        const Icon = MILESTONE_ICON[m.kind];
        return (
          <li key={m.id} className="relative pb-5 pl-7 last:pb-0">
            <span className={cn("absolute -left-[13px] top-0 grid size-6 place-items-center rounded-full border bg-card", m.inferred ? "border-dashed border-warning/60 text-warning" : "border-border text-primary")}>
              <Icon className="size-3" />
            </span>
            <p className="text-xs text-muted-foreground">{fmtDate(m.time)}</p>
            <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
              {m.url ? <ExternalLink href={m.url}>{m.title}</ExternalLink> : m.title}
              {m.inferred && <InferredBadge />}
            </p>
            <p className="text-sm text-muted-foreground">{m.detail}</p>
          </li>
        );
      })}
    </ol>
  );
}

export function StoryView() {
  const a = useAnalysis();
  const { owner, repo } = useRepo();
  const d = derive(a);
  const story = React.useMemo(() => buildStoryFromDerived(a, d), [a, d]);
  const base = repoBase(owner, repo);
  const [active, setActive] = React.useState<string | null>(null);

  React.useEffect(() => {
    const els = story.chapters.map((c) => document.getElementById(c.id)).filter(Boolean) as HTMLElement[];
    const io = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting).sort((x, y) => x.boundingClientRect.top - y.boundingClientRect.top)[0];
        if (visible) setActive(visible.target.id);
      },
      { rootMargin: "-20% 0px -60% 0px" },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [story.chapters]);

  return (
    <div>
      <PageHeader
        eyebrow="Project story"
        title={`The story of ${a.repo.name}`}
        description={story.intro}
        actions={
          <Button asChild variant="outline">
            <Link href={`${base}/present`}>
              <Presentation /> Present
            </Link>
          </Button>
        }
      />
      <div className="mb-6 rounded-xl border border-border bg-subtle px-4 py-3 text-sm text-muted-foreground">
        Every chapter is computed from commit dates, messages, tags, releases and changed files. Chapter themes and kinds of work are{" "}
        <strong className="font-medium text-foreground">inferred from commit messages</strong> with fixed rules and are marked as such. Quiet periods are gaps longer than {story.inactivityThresholdDays} days.
      </div>
      <CoverageNotice className="mb-6" />

      {story.chapters.length === 0 ? (
        <p className="text-muted-foreground">{story.intro}</p>
      ) : (
        <div className="grid gap-8 lg:grid-cols-[220px_minmax(0,1fr)] 2xl:grid-cols-[220px_minmax(0,1fr)_320px]">
          <nav aria-label="Chapters" className="hidden lg:block">
            <ol className="sticky top-20 space-y-0.5 text-sm">
              {story.chapters.map((c, i) => (
                <li key={c.id}>
                  <a href={`#${c.id}`} className={cn("block rounded-md px-2.5 py-1.5 leading-snug transition-colors hover:bg-accent", active === c.id ? "bg-card font-medium text-foreground shadow-soft" : "text-muted-foreground")}>
                    <span className="mr-1.5 tabular-nums text-primary">{i + 1}.</span>
                    {c.title}
                  </a>
                </li>
              ))}
            </ol>
          </nav>
          <div className="flex min-w-0 flex-col gap-5">
            {story.chapters.map((ch, i) => {
              const gap = story.interludes.find((it) => it.afterChapter === i);
              return (
                <React.Fragment key={ch.id}>
                  <ChapterCard ch={ch} index={i} />
                  {gap && (
                    <div className="flex items-center gap-3 px-2 text-sm text-muted-foreground">
                      <div className="h-px flex-1 border-t border-dashed border-border" />
                      <Coffee className="size-4" />
                      <span>
                        Quiet for {duration(gap.end - gap.start)}: no commits from {fmtMonth(gap.start)} to {fmtMonth(gap.end)}
                      </span>
                      <div className="h-px flex-1 border-t border-dashed border-border" />
                    </div>
                  )}
                </React.Fragment>
              );
            })}
            <section className="rounded-2xl border border-border bg-card p-5 shadow-soft sm:p-7">
              <p className="text-xs font-semibold uppercase tracking-wider text-secondary">Where things stand</p>
              <h3 className="mt-1 flex items-center gap-2 font-serif text-2xl font-semibold">
                Recent development {story.recent.trend === "up" ? <TrendingUp className="size-5 text-success" /> : story.recent.trend === "down" ? <TrendingDown className="size-5 text-warning" /> : null}
              </h3>
              <p className="mt-2 text-[15px]">{story.recent.summary}</p>
              <dl className="mt-4 grid grid-cols-3 gap-3 text-sm">
                <div>
                  <dt className="text-xs text-muted-foreground">Last 30 days</dt>
                  <dd className="font-serif text-xl font-semibold">{num(story.recent.last30)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Last 90 days</dt>
                  <dd className="font-serif text-xl font-semibold">{num(story.recent.last90)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Authors (90 days)</dt>
                  <dd className="font-serif text-xl font-semibold">{num(story.recent.authors90)}</dd>
                </div>
              </dl>
            </section>
          </div>
          <aside className="min-w-0 lg:col-start-2 2xl:col-start-auto">
            <div className="2xl:sticky 2xl:top-20">
              <SectionTitle>Milestones</SectionTitle>
              <div className="max-h-none overflow-auto rounded-2xl border border-border bg-card p-5 shadow-soft 2xl:max-h-[calc(100dvh-8rem)]">
                <MilestoneList milestones={story.milestones} />
              </div>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
