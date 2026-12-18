"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  Download,
  ExternalLink as ExternalIcon,
  FileJson,
  FileSpreadsheet,
  FileText,
  FlaskConical,
  GitFork,
  Loader2,
  Lock,
  RefreshCw,
  Star,
  WifiOff,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress, Tooltip } from "@/components/ui/misc";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Avatar, EmptyState } from "@/components/common";
import { useSession } from "@/components/session";
import { useRepo } from "./repo-provider";
import { isFavorite, setFavorite } from "@/lib/storage/db";
import { exportCsv, exportJson, exportPdf } from "@/lib/export/download";
import { ago, compact, num } from "@/lib/format";
import { cn } from "@/lib/utils";

function ErrorPanel() {
  const { error, analyze, owner, repo } = useRepo();
  const { session, signIn } = useSession();
  if (!error) return null;
  const titles: Record<string, string> = {
    not_found: "Repository not found",
    rate_limited: "GitHub rate limit reached",
    unavailable: "Repository unavailable",
    unauthorized: "Session expired",
    forbidden: "Access refused",
    too_many_requests: "Slow down",
  };
  return (
    <div className="mx-auto max-w-xl py-16">
      <EmptyState icon={AlertTriangle} title={titles[error.code] ?? "Analysis failed"}>
        <p>{error.message}</p>
        {error.code === "rate_limited" && error.resetAt && <p className="mt-2">The limit resets {new Date(error.resetAt).toLocaleTimeString()}.</p>}
        {error.code === "not_found" && (
          <p className="mt-2">
            Check the spelling of <span className="font-mono">{owner}/{repo}</span>. Deleted, renamed and private repositories look the same from outside.
          </p>
        )}
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <Button onClick={analyze}>
            <RefreshCw /> Try again
          </Button>
          {session?.authEnabled && !session.user && (error.code === "not_found" || error.code === "rate_limited") && (
            <Button variant="outline" onClick={() => signIn()}>
              Sign in with GitHub
            </Button>
          )}
          <Button variant="ghost" asChild>
            <Link href="/">Back home</Link>
          </Button>
        </div>
      </EmptyState>
    </div>
  );
}

export function AnalysisProgress() {
  const { progress, cancel, owner, repo } = useRepo();
  return (
    <div className="mx-auto flex max-w-lg flex-col items-center px-6 py-20 text-center" role="status" aria-live="polite">
      <Loader2 className="mb-4 size-7 animate-spin text-primary" />
      <p className="font-serif text-2xl font-semibold">Reading {owner}/{repo}</p>
      <p className="mt-1 text-sm text-muted-foreground">
        {progress?.phase ?? "Starting"}
        {progress?.detail ? ` · ${progress.detail}` : ""}
      </p>
      <Progress value={Math.round((progress?.value ?? 0) * 100)} className="mt-5 w-full" aria-label="Analysis progress" />
      <Button variant="ghost" size="sm" className="mt-5" onClick={cancel}>
        <X /> Cancel
      </Button>
      <p className="mt-6 max-w-sm text-xs text-muted-foreground">
        GitStory pages through the GitHub API within its rate limits. Large histories are capped by the commit limit in Settings, and the result is clearly marked as partial.
      </p>
    </div>
  );
}

/** Renders page content only once an analysis is available. */
export function RepoGate({ children }: { children: React.ReactNode }) {
  const { status, analysis, analyze } = useRepo();
  if (analysis) return <>{children}</>;
  if (status === "error") return <ErrorPanel />;
  if (status === "cancelled")
    return (
      <div className="mx-auto max-w-xl py-16">
        <EmptyState title="Analysis cancelled">
          <Button className="mt-4" onClick={analyze}>
            <RefreshCw /> Start again
          </Button>
        </EmptyState>
      </div>
    );
  return <AnalysisProgress />;
}

function FavoriteButton() {
  const { analysis } = useRepo();
  const [fav, setFav] = React.useState(false);
  React.useEffect(() => {
    if (analysis && analysis.scope !== "demo") void isFavorite(analysis.repo.owner, analysis.repo.name).then(setFav);
  }, [analysis]);
  if (!analysis || analysis.scope === "demo") return null;
  const toggle = async () => {
    await setFavorite({ owner: analysis.repo.owner, repo: analysis.repo.name, fullName: analysis.repo.fullName, description: analysis.scope === "private" ? null : analysis.repo.description }, !fav);
    setFav(!fav);
  };
  return (
    <Button variant="outline" size="sm" onClick={toggle} aria-pressed={fav}>
      <Star className={cn(fav && "fill-primary text-primary")} /> {fav ? "Favorited" : "Favorite"}
    </Button>
  );
}

export function ExportMenu({ size = "sm" }: { size?: "sm" | "default" }) {
  const { analysis } = useRepo();
  const [busy, setBusy] = React.useState(false);
  if (!analysis) return null;
  const pdf = async () => {
    setBusy(true);
    try {
      await exportPdf(analysis);
    } finally {
      setBusy(false);
    }
  };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size={size} disabled={busy}>
          {busy ? <Loader2 className="animate-spin" /> : <Download />} Export
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuLabel>Download</DropdownMenuLabel>
        <DropdownMenuItem onSelect={() => void pdf()}>
          <FileText /> Story report (PDF)
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => exportJson(analysis)}>
          <FileJson /> Full analysis (JSON)
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => exportCsv(analysis, "commits")}>
          <FileSpreadsheet /> Commits (CSV)
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => exportCsv(analysis, "contributors")}>
          <FileSpreadsheet /> Contributors (CSV)
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => exportCsv(analysis, "monthly")}>
          <FileSpreadsheet /> Monthly activity (CSV)
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function CoverageBadge() {
  const { analysis } = useRepo();
  if (!analysis) return null;
  const c = analysis.coverage;
  if (analysis.scope === "demo") return null;
  return c.complete ? (
    <Tooltip content={`${c.commitsFetched === 1 ? "The only commit" : `All ${num(c.commitsFetched)} commits`} on ${analysis.repo.defaultBranch} ${c.commitsFetched === 1 ? "was" : "were"} analyzed.`}>
      <Badge variant="success" tabIndex={0}>
        <CheckCircle2 /> Complete history
      </Badge>
    </Tooltip>
  ) : (
    <Tooltip content={c.notes[0] ?? "Only part of the history was analyzed."}>
      <Badge variant="warning" tabIndex={0}>
        <AlertTriangle /> Partial: {num(c.commitsFetched)}
        {c.totalCommits ? ` of ${num(c.totalCommits)}` : ""} commits
      </Badge>
    </Tooltip>
  );
}

export function RepoHeader() {
  const { analysis, status, analyze, cancel, fromCache, cachedAt, stale, isDemo, progress } = useRepo();
  const [online, setOnline] = React.useState(true);
  React.useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  if (!analysis) return null;
  const r = analysis.repo;
  return (
    <div className="no-print border-b border-border bg-card/60">
      {isDemo && (
        <div className="flex items-center gap-2 bg-warning-soft px-4 py-2 text-sm text-warning sm:px-8">
          <FlaskConical className="size-4 shrink-0" />
          <span>
            <strong>Demo mode.</strong> This is a fictional repository generated for demonstration. Nothing here is real GitHub data.
          </span>
        </div>
      )}
      {status === "analyzing" && (
        <div className="flex items-center gap-3 bg-primary-soft px-4 py-2 text-sm sm:px-8" role="status" aria-live="polite">
          <Loader2 className="size-4 animate-spin text-primary" />
          <span className="min-w-0 flex-1 truncate">
            Refreshing: {progress?.phase}
            {progress?.detail ? ` · ${progress.detail}` : ""}
          </span>
          <Button size="sm" variant="ghost" onClick={cancel}>
            Cancel
          </Button>
        </div>
      )}
      <div className="flex flex-col gap-3 px-4 py-4 sm:px-8 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <Avatar src={r.ownerAvatar} name={r.owner} size={40} className="rounded-xl" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="truncate font-serif text-xl font-semibold tracking-tight">{r.fullName}</p>
              {r.private && (
                <Badge variant="muted">
                  <Lock /> Private
                </Badge>
              )}
              {r.archived && (
                <Badge variant="muted">
                  <Archive /> Archived
                </Badge>
              )}
              {r.fork && (
                <Badge variant="muted">
                  <GitFork /> Fork
                </Badge>
              )}
              <CoverageBadge />
            </div>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                <Star className="size-3" /> {compact(r.stars)}
              </span>
              <span className="inline-flex items-center gap-1">
                <GitFork className="size-3" /> {compact(r.forks)}
              </span>
              {!isDemo && (
                <span>
                  {fromCache ? "Cached" : "Analyzed"} {ago(cachedAt ?? Date.parse(analysis.fetchedAt))}
                  {stale && " · may be out of date"}
                </span>
              )}
              {!online && (
                <span className="inline-flex items-center gap-1 text-warning">
                  <WifiOff className="size-3" /> Offline, showing cached data
                </span>
              )}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {r.htmlUrl && (
            <Button variant="ghost" size="sm" asChild>
              <a href={r.htmlUrl} target="_blank" rel="noopener noreferrer">
                <ExternalIcon /> GitHub
              </a>
            </Button>
          )}
          <FavoriteButton />
          {!isDemo && (
            <Button variant="outline" size="sm" onClick={analyze} disabled={status === "analyzing" || !online}>
              <RefreshCw className={cn(status === "analyzing" && "animate-spin")} /> Refresh
            </Button>
          )}
          <ExportMenu />
        </div>
      </div>
    </div>
  );
}

/** Inline notice listing data limitations, shown on pages where they matter. */
export function CoverageNotice({ className, extra }: { className?: string; extra?: React.ReactNode }) {
  const { analysis } = useRepo();
  if (!analysis || (analysis.coverage.complete && analysis.coverage.notes.length === 0 && !extra)) return null;
  const notes = analysis.coverage.notes.filter((n) => !n.startsWith("Demo mode"));
  if (!notes.length && !extra) return null;
  return (
    <div className={cn("rounded-xl border border-warning/30 bg-warning-soft/60 px-4 py-3 text-sm", className)}>
      <p className="flex items-center gap-2 font-medium text-warning">
        <AlertTriangle className="size-4" /> Data coverage
      </p>
      <ul className="mt-1 list-disc space-y-0.5 pl-6 text-foreground/80">
        {notes.map((n) => (
          <li key={n}>{n}</li>
        ))}
        {extra}
      </ul>
    </div>
  );
}
