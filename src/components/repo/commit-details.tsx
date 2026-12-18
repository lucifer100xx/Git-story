"use client";

import * as React from "react";
import { ExternalLink as ExternalIcon, FileMinus, FilePen, FilePlus, FileSymlink, Loader2 } from "lucide-react";
import { useRepo } from "./repo-provider";
import { apiGet, describeError } from "@/lib/analyzer/api";
import { getCommitDetail, putCommitDetail } from "@/lib/storage/db";
import { getSettings } from "@/lib/storage/settings";
import type { Commit, FileChange } from "@/lib/types";
import { bodyOf } from "@/lib/analysis/text";
import { num } from "@/lib/format";

/** GitHub anchors a file in a commit diff with the SHA-256 of its path. */
async function diffAnchor(filename: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(filename));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
}

export function useCommitDetail(commit: Commit, enabled: boolean) {
  const { analysis } = useRepo();
  const [detail, setDetail] = React.useState<Commit | null>(commit.files ? commit : null);
  const [error, setError] = React.useState<string | null>(null);
  const shouldFetch = enabled && !detail && !error && Boolean(analysis) && analysis?.scope !== "demo";
  const loading = shouldFetch;
  React.useEffect(() => {
    if (!enabled || detail || !analysis || analysis.scope === "demo") return;
    let cancelled = false;
    const ac = new AbortController();
    (async () => {
      const cached = await getCommitDetail(analysis.id, commit.sha).catch(() => null);
      if (cached) return cached;
      const res = await apiGet<Commit>("commit", { owner: analysis.repo.owner, repo: analysis.repo.name, sha: commit.sha }, ac.signal);
      void putCommitDetail(analysis.id, analysis.scope, res.data, getSettings().cachePrivate);
      return res.data;
    })()
      .then((c) => !cancelled && setDetail(c))
      .catch((e) => !cancelled && setError(describeError(e).message));
    return () => {
      cancelled = true;
      ac.abort();
    };
  }, [enabled, detail, analysis, commit.sha]);
  return { detail, error, loading };
}

const STATUS_ICON: Record<string, React.ComponentType<{ className?: string }>> = { added: FilePlus, removed: FileMinus, renamed: FileSymlink };

function FileRow({ f, commitUrl }: { f: FileChange; commitUrl: string }) {
  const [href, setHref] = React.useState<string | null>(null);
  React.useEffect(() => {
    if (commitUrl) void diffAnchor(f.filename).then((h) => setHref(`${commitUrl}#diff-${h}`));
  }, [commitUrl, f.filename]);
  const Icon = STATUS_ICON[f.status] ?? FilePen;
  const total = f.additions + f.deletions;
  return (
    <li className="flex items-center gap-2 py-1 text-[13px]">
      <Icon className="size-3.5 shrink-0 text-muted-foreground" aria-label={f.status} />
      <span className="min-w-0 flex-1 truncate font-mono text-xs" title={f.previousFilename ? `${f.previousFilename} → ${f.filename}` : f.filename}>
        {f.previousFilename ? <span className="text-muted-foreground">{f.previousFilename} → </span> : null}
        {f.filename}
      </span>
      <span className="shrink-0 font-mono text-xs tabular-nums text-success">+{num(f.additions)}</span>
      <span className="shrink-0 font-mono text-xs tabular-nums text-destructive">−{num(f.deletions)}</span>
      <span className="hidden w-16 shrink-0 sm:flex h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden="true">
        <span className="bg-success" style={{ width: total ? `${(f.additions / total) * 100}%` : 0 }} />
        <span className="bg-destructive" style={{ width: total ? `${(f.deletions / total) * 100}%` : 0 }} />
      </span>
      {href && (
        <a href={href} target="_blank" rel="noopener noreferrer" className="shrink-0 text-muted-foreground hover:text-primary" aria-label={`View diff of ${f.filename} on GitHub`}>
          <ExternalIcon className="size-3.5" />
        </a>
      )}
    </li>
  );
}

export function CommitDetails({ commit }: { commit: Commit }) {
  const { detail, error, loading } = useCommitDetail(commit, true);
  const body = bodyOf(commit.message);
  return (
    <div className="mt-2 rounded-lg border border-border bg-subtle p-3">
      {body && <pre className="mb-3 max-h-48 overflow-auto whitespace-pre-wrap break-words font-sans text-[13px] text-foreground/85">{body}</pre>}
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span>
          SHA <span className="font-mono text-foreground">{commit.sha}</span>
        </span>
        {commit.parents.length > 0 && <span>Parents: {commit.parents.map((p) => p.slice(0, 7)).join(", ")}</span>}
        {commit.committerDate !== commit.date && <span>Committed {new Date(commit.committerDate).toUTCString()}</span>}
      </div>
      <div className="mt-3">
        {loading && (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> Loading changed files…
          </p>
        )}
        {error && <p className="text-sm text-destructive">{error}</p>}
        {detail?.files && (
          <>
            <p className="mb-1 text-xs font-medium text-muted-foreground">
              {num(detail.files.length)} file{detail.files.length === 1 ? "" : "s"} changed
              {detail.additions !== undefined && ` · +${num(detail.additions)} −${num(detail.deletions ?? 0)}`}
              {detail.filesTruncated && " · GitHub lists at most 300 files"}
            </p>
            <ul className="max-h-72 overflow-auto">
              {detail.files.map((f) => (
                <FileRow key={f.filename} f={f} commitUrl={commit.htmlUrl} />
              ))}
            </ul>
          </>
        )}
      </div>
      {commit.htmlUrl && (
        <a href={commit.htmlUrl} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
          View commit on GitHub <ExternalIcon className="size-3" />
        </a>
      )}
    </div>
  );
}
