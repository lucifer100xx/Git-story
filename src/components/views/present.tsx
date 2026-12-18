"use client";

import * as React from "react";
import { pluralize } from "@/lib/analysis/text";
import { useNow } from "@/lib/hooks";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Expand, Shrink, X } from "lucide-react";
import { useAnalysis, useRepo } from "@/components/repo/repo-provider";
import { Avatar, InferredBadge } from "@/components/common";
import { LogoMark } from "@/components/layout/logo";
import { LanguageBar } from "@/components/charts/language-bar";
import { CategoryStrip } from "./story";
import { STATUS_META } from "./health";
import { Button } from "@/components/ui/button";
import { derive } from "@/lib/analysis/derive";
import { buildStoryFromDerived } from "@/lib/analysis/story";
import { fileStats } from "@/lib/analysis/files";
import { releaseJourney } from "@/lib/analysis/releases";
import { healthChecks } from "@/lib/analysis/health";
import { compact, duration, fmtDate, fmtMonth, num } from "@/lib/format";
import { cn } from "@/lib/utils";
import { repoBase } from "./overview";

interface Slide {
  id: string;
  kicker: string;
  title: string;
  body: React.ReactNode;
}

function Big({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <div className="font-serif text-4xl font-semibold tracking-tight sm:text-5xl">{value}</div>
      <div className="mt-1 text-sm text-muted-foreground">{label}</div>
    </div>
  );
}

export function PresentView() {
  const a = useAnalysis();
  const { owner, repo } = useRepo();
  const d = derive(a);
  const story = React.useMemo(() => buildStoryFromDerived(a, d), [a, d]);
  const files = React.useMemo(() => fileStats(a, d), [a, d]);
  const journey = React.useMemo(() => releaseJourney(a, d), [a, d]);
  const now = useNow();
  const health = React.useMemo(() => healthChecks(a, now, d), [a, now, d]);
  const [index, setIndex] = React.useState(0);
  const [fs, setFs] = React.useState(false);
  const rootRef = React.useRef<HTMLDivElement>(null);
  const base = repoBase(owner, repo);

  const slides: Slide[] = React.useMemo(() => {
    const first = d.first;
    const ch0 = story.chapters[0];
    const s: Slide[] = [
      {
        id: "intro",
        kicker: a.scope === "demo" ? "Demo repository (fictional data)" : "GitStory presents",
        title: a.repo.fullName,
        body: (
          <div>
            {a.repo.description && <p className="max-w-3xl font-serif text-2xl leading-snug text-pretty sm:text-3xl">{a.repo.description}</p>}
            <div className="mt-10 grid grid-cols-2 gap-8 sm:grid-cols-4">
              <Big label="stars" value={compact(a.repo.stars)} />
              <Big label={a.coverage.complete ? "commits" : "commits analyzed"} value={compact(a.coverage.commitsFetched)} />
              <Big label="authors" value={num(d.authors.length)} />
              <Big label="old" value={duration(now - Date.parse(a.repo.createdAt))} />
            </div>
          </div>
        ),
      },
      {
        id: "origin",
        kicker: "Project origin",
        title: a.coverage.complete ? "Where it began" : "The earliest analyzed history",
        body: first ? (
          <div className="max-w-3xl">
            <p className="text-xl leading-relaxed">
              {a.coverage.complete ? "The first commit" : "The earliest commit GitStory fetched"} landed on <strong>{fmtDate(first.time)}</strong>, by <strong>{first.authorDisplay}</strong>:
            </p>
            <blockquote className="mt-5 border-l-4 border-primary pl-5 font-serif text-3xl leading-snug">{first.subject || "(no message)"}</blockquote>
            {ch0 && <p className="mt-8 text-lg text-muted-foreground">{ch0.summary.join(" ")}</p>}
            <p className="mt-4 text-sm text-muted-foreground">Repository created on GitHub {fmtDate(a.repo.createdAt)}.</p>
          </div>
        ) : (
          <p className="text-xl">No commits yet.</p>
        ),
      },
      {
        id: "milestones",
        kicker: "Development milestones",
        title: `${story.chapters.length} chapters, ${story.milestones.filter((m) => !m.inferred).length} recorded milestones`,
        body: (
          <ol className="grid max-w-5xl gap-x-10 gap-y-4 sm:grid-cols-2">
            {story.milestones.filter((m) => m.kind !== "created").slice(0, 10).map((m) => (
              <li key={m.id} className="flex gap-4">
                <span className="w-24 shrink-0 pt-0.5 text-sm tabular-nums text-muted-foreground">{fmtMonth(m.time)}</span>
                <span>
                  <span className="flex items-center gap-2 text-lg font-medium">
                    {m.title} {m.inferred && <InferredBadge />}
                  </span>
                  <span className="line-clamp-2 text-sm text-muted-foreground">{m.detail}</span>
                </span>
              </li>
            ))}
          </ol>
        ),
      },
    ];
    story.chapters.forEach((ch, i) => {
      s.push({
        id: ch.id,
        kicker: `Chapter ${i + 1} · ${fmtMonth(ch.start)} – ${fmtMonth(ch.end)}`,
        title: ch.title,
        body: (
          <div className="grid max-w-5xl gap-10 lg:grid-cols-[1.3fr_1fr]">
            <div className="space-y-3 text-lg leading-relaxed">
              {ch.summary.map((x) => (
                <p key={x}>{x}</p>
              ))}
              {ch.themeInferred && (
                <p className="pt-2">
                  <InferredBadge label="Theme inferred" />
                </p>
              )}
            </div>
            <div>
              <CategoryStrip categories={ch.categories} total={ch.commitCount} />
              <div className="mt-6 flex flex-wrap gap-2">
                {ch.authors.slice(0, 6).map((x) => (
                  <span key={x.key} className="inline-flex items-center gap-2 rounded-full bg-muted py-1 pl-1 pr-3 text-sm">
                    <Avatar src={x.avatar} name={x.display} size={24} /> {x.display}
                  </span>
                ))}
              </div>
            </div>
          </div>
        ),
      });
      const gap = story.interludes.find((it) => it.afterChapter === i);
      if (gap) {
        s.push({ id: `gap-${i}`, kicker: "Interlude", title: `${duration(gap.end - gap.start)} of quiet`, body: <p className="text-xl text-muted-foreground">No commits on the default branch from {fmtDate(gap.start)} to {fmtDate(gap.end)}.</p> });
      }
    });
    const joined = [...d.authors].sort((x, y) => x.first - y.first);
    s.push(
      {
        id: "contributors",
        kicker: "Contributor journey",
        title: `${num(d.authors.length)} people in the analyzed history`,
        body: (
          <div className="grid max-w-5xl gap-10 lg:grid-cols-2">
            <div>
              <p className="mb-3 text-sm font-medium text-muted-foreground">In order of first commit</p>
              <ol className="space-y-2">
                {joined.slice(0, 8).map((x) => (
                  <li key={x.key} className="flex items-center gap-3 text-lg">
                    <Avatar src={x.avatar} name={x.display} size={30} />
                    <span className="flex-1 truncate">{x.display}</span>
                    <span className="text-sm text-muted-foreground">{fmtMonth(x.first)}</span>
                  </li>
                ))}
              </ol>
            </div>
            <div>
              <p className="mb-3 text-sm font-medium text-muted-foreground">Most commits (participation, not productivity)</p>
              <ol className="space-y-2">
                {d.authors.slice(0, 8).map((x) => (
                  <li key={x.key} className="flex items-center gap-3 text-lg">
                    <span className="h-2 rounded-full bg-primary" style={{ width: `${(x.commits / d.authors[0].commits) * 160}px` }} />
                    <span className="flex-1 truncate">{x.display}</span>
                    <span className="text-sm tabular-nums text-muted-foreground">{num(x.commits)}</span>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        ),
      },
      {
        id: "code",
        kicker: "Code evolution",
        title: "What the code is made of, and where it changes",
        body: (
          <div className="grid max-w-5xl gap-10 lg:grid-cols-2">
            <LanguageBar languages={a.languages} />
            <div>
              <p className="mb-3 text-sm font-medium text-muted-foreground">{files.sampleSize ? `Most-changed files (${num(files.sampleSize)} recent commits)` : "File-level data was not fetched"}</p>
              <ol className="space-y-1.5 font-mono text-sm">
                {files.files.slice(0, 8).map((f) => (
                  <li key={f.path} className="flex justify-between gap-4">
                    <span className="truncate">{f.path}</span>
                    <span className="text-muted-foreground">{f.commits}×</span>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        ),
      },
      {
        id: "releases",
        kicker: "Release history",
        title: journey.length ? `${journey.length} versions, from ${journey[0].name} to ${journey[journey.length - 1].name}` : "No releases yet",
        body: journey.length ? (
          <ol className="flex max-w-6xl flex-wrap gap-3">
            {journey.slice(-16).map((r) => (
              <li key={r.name} className="rounded-xl border border-border bg-card px-4 py-3 shadow-soft">
                <p className="font-serif text-xl font-semibold">{r.name}</p>
                <p className="text-sm text-muted-foreground">{fmtDate(r.time)}</p>
                {r.commitsSincePrevious !== null && <p className="text-xs text-muted-foreground">{pluralize(r.commitsSincePrevious, "commit")}</p>}
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-xl text-muted-foreground">This project hasn&apos;t published releases or tags.</p>
        ),
      },
      {
        id: "status",
        kicker: "Current project status",
        title: "Where things stand today",
        body: (
          <div className="max-w-5xl">
            <p className="text-2xl leading-snug">{story.recent.summary}</p>
            <ul className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {health.map((h) => {
                const meta = STATUS_META[h.status];
                return (
                  <li key={h.id} className="rounded-xl border border-border bg-card p-4">
                    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium", meta.className)}>
                      <meta.icon className="size-3.5" /> {meta.label}
                    </span>
                    <p className="mt-2 font-medium">{h.label}</p>
                    <p className="text-sm text-muted-foreground">{h.value}</p>
                  </li>
                );
              })}
            </ul>
            <p className="mt-4 text-xs text-muted-foreground">Rule-based signals about activity and configuration. They do not measure code quality, security or reliability.</p>
          </div>
        ),
      },
    );
    return s;
  }, [a, d, story, files, journey, health, now]);

  const toggleFs = React.useCallback(async () => {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await rootRef.current?.requestFullscreen?.();
  }, []);

  const go = React.useCallback((i: number) => setIndex(Math.max(0, Math.min(slides.length - 1, i))), [slides.length]);

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && ["INPUT", "TEXTAREA", "SELECT"].includes(e.target.tagName)) return;
      if (["ArrowRight", "PageDown", " ", "Enter"].includes(e.key)) {
        e.preventDefault();
        go(index + 1);
      } else if (["ArrowLeft", "PageUp", "Backspace"].includes(e.key)) {
        e.preventDefault();
        go(index - 1);
      } else if (e.key === "Home") go(0);
      else if (e.key === "End") go(slides.length - 1);
      else if (e.key.toLowerCase() === "f" && !e.metaKey && !e.ctrlKey) void toggleFs();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, index, slides.length, toggleFs]);

  React.useEffect(() => {
    const onFs = () => setFs(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  const slide = slides[index];
  return (
    <div ref={rootRef} className="fixed inset-0 z-40 flex flex-col bg-background" role="region" aria-roledescription="presentation" aria-label={`${a.repo.fullName} story presentation`}>
      <header className="flex items-center gap-3 px-6 py-4">
        <LogoMark className="size-6" />
        <span className="truncate text-sm text-muted-foreground">{a.repo.fullName}</span>
        <div className="flex-1" />
        <span className="text-sm tabular-nums text-muted-foreground" aria-live="polite">
          {index + 1} / {slides.length}
        </span>
        <Button variant="ghost" size="icon-sm" onClick={toggleFs} aria-label={fs ? "Exit fullscreen" : "Enter fullscreen (F)"}>
          {fs ? <Shrink /> : <Expand />}
        </Button>
        <Button variant="ghost" size="icon-sm" asChild aria-label="Close presentation">
          <Link href={`${base}/story`}>
            <X />
          </Link>
        </Button>
      </header>
      <main key={slide.id} className="flex flex-1 flex-col justify-center overflow-auto px-6 pb-6 animate-fade-up sm:px-16 lg:px-24" aria-roledescription="slide" aria-label={`${index + 1} of ${slides.length}: ${slide.title}`}>
        <p className="text-sm font-semibold uppercase tracking-[0.18em] text-primary">{slide.kicker}</p>
        <h1 className="mb-10 mt-3 max-w-5xl font-serif text-4xl font-semibold leading-[1.08] tracking-tight text-balance sm:text-6xl">{slide.title}</h1>
        {slide.body}
      </main>
      <footer className="flex items-center gap-4 px-6 pb-5">
        <Button variant="outline" size="icon" onClick={() => go(index - 1)} disabled={index === 0} aria-label="Previous slide">
          <ChevronLeft />
        </Button>
        <div className="flex flex-1 items-center justify-center gap-1.5 overflow-hidden" role="tablist" aria-label="Slides">
          {slides.map((s, i) => (
            <button
              key={s.id}
              type="button"
              role="tab"
              aria-selected={i === index}
              aria-label={`Slide ${i + 1}: ${s.title}`}
              onClick={() => go(i)}
              className={cn("h-1.5 rounded-full transition-all", i === index ? "w-8 bg-primary" : "w-1.5 bg-border hover:bg-muted-foreground")}
            />
          ))}
        </div>
        <Button variant="outline" size="icon" onClick={() => go(index + 1)} disabled={index === slides.length - 1} aria-label="Next slide">
          <ChevronRight />
        </Button>
      </footer>
      <p className="sr-only">Use the arrow keys to move between slides and F for fullscreen.</p>
    </div>
  );
}
