"use client";

import * as React from "react";
import { useNow } from "@/lib/hooks";
import { analyzeRepository, loadBranchInto, loadMoreHistory, type Progress } from "@/lib/analyzer/run";
import { ApiError, describeError } from "@/lib/analyzer/api";
import { buildDemoAnalysis } from "@/lib/demo/demo-data";
import { getCachedAnalysis, putAnalysis, recordHistory } from "@/lib/storage/db";
import { getSettings, useSettings } from "@/lib/storage/settings";
import type { Analysis, ApiErrorCode } from "@/lib/types";
import { isDemo } from "@/lib/validation/repo";
import { useSession } from "@/components/session";

export type RepoStatus = "idle" | "loading-cache" | "analyzing" | "ready" | "error" | "cancelled";

interface RepoCtx {
  owner: string;
  repo: string;
  status: RepoStatus;
  analysis: Analysis | null;
  progress: Progress | null;
  error: { code: ApiErrorCode; message: string; resetAt?: number } | null;
  fromCache: boolean;
  cachedAt: number | null;
  stale: boolean;
  isDemo: boolean;
  persisted: boolean;
  analyze: () => void;
  cancel: () => void;
  loadBranch: (name: string) => Promise<void>;
  loadOlder: (pages?: number) => Promise<void>;
  updateAnalysis: (fn: (a: Analysis) => Analysis) => void;
}

const RepoContext = React.createContext<RepoCtx | null>(null);

export function RepoProvider({ owner, repo, children }: { owner: string; repo: string; children: React.ReactNode }) {
  const demo = isDemo(owner, repo);
  const { session, loading: sessionLoading } = useSession();
  const settings = useSettings();
  const [status, setStatus] = React.useState<RepoStatus>(demo ? "ready" : "idle");
  const [analysis, setAnalysis] = React.useState<Analysis | null>(() => (demo ? buildDemoAnalysis() : null));
  const [progress, setProgress] = React.useState<Progress | null>(null);
  const [error, setError] = React.useState<RepoCtx["error"]>(null);
  const [fromCache, setFromCache] = React.useState(false);
  const [cachedAt, setCachedAt] = React.useState<number | null>(null);
  const [persisted, setPersisted] = React.useState(false);
  const controller = React.useRef<AbortController | null>(null);

  const persist = React.useCallback(async (a: Analysis) => {
    const allowPrivate = getSettings().cachePrivate;
    const ok = await putAnalysis(a, { allowPrivate }).catch(() => false);
    setPersisted(ok);
    await recordHistory(a).catch(() => undefined);
  }, []);

  const analyze = React.useCallback(() => {
    if (demo) return;
    controller.current?.abort();
    const ac = new AbortController();
    controller.current = ac;
    setStatus("analyzing");
    setError(null);
    setProgress({ phase: "Starting", value: 0 });
    const s = getSettings();
    analyzeRepository(owner, repo, { maxCommits: s.maxCommits, fileDetailCount: s.fileDetailCount, branchLimit: s.branchLimit, tryGraphQL: Boolean(session?.user || session?.serverToken) }, ac.signal, (p) => {
      if (!ac.signal.aborted) setProgress(p);
    })
      .then(async (a) => {
        if (ac.signal.aborted) return;
        setAnalysis(a);
        setFromCache(false);
        setCachedAt(Date.now());
        setStatus("ready");
        await persist(a);
      })
      .catch((err) => {
        if (ac.signal.aborted || (err instanceof ApiError && err.code === "aborted")) {
          setStatus((prev) => (prev === "analyzing" ? (analysis ? "ready" : "cancelled") : prev));
          return;
        }
        setError(describeError(err));
        setStatus("error");
      });
  }, [demo, owner, repo, session, persist, analysis]);

  const cancel = React.useCallback(() => {
    controller.current?.abort();
    setStatus(analysis ? "ready" : "cancelled");
    setProgress(null);
  }, [analysis]);

  // Initial load: cache first, then analyze when nothing usable is cached.
  const started = React.useRef(false);
  React.useEffect(() => {
    if (demo || sessionLoading || started.current) return;
    started.current = true;
    setStatus("loading-cache");
    getCachedAnalysis(owner, repo)
      .then((hit) => {
        if (hit) {
          setAnalysis(hit.analysis);
          setFromCache(true);
          setCachedAt(hit.savedAt);
          setPersisted(true);
          setStatus("ready");
          void recordHistory(hit.analysis).catch(() => undefined);
          const ttl = getSettings().cacheTtlHours * 3_600_000;
          if (Date.now() - hit.savedAt > ttl && navigator.onLine) analyze();
        } else {
          analyze();
        }
      })
      .catch(() => analyze());
  }, [demo, owner, repo, sessionLoading, analyze]);

  React.useEffect(() => () => controller.current?.abort(), []);

  const loadBranch = React.useCallback(
    async (name: string) => {
      if (!analysis || demo) return;
      const ac = new AbortController();
      const next = await loadBranchInto(analysis, name, ac.signal);
      setAnalysis(next);
      await persist(next);
    },
    [analysis, demo, persist],
  );

  const loadOlder = React.useCallback(
    async (pages = 3) => {
      if (!analysis || demo || analysis.coverage.complete) return;
      const ac = new AbortController();
      const next = await loadMoreHistory(analysis, pages, ac.signal);
      setAnalysis(next);
      await persist(next);
    },
    [analysis, demo, persist],
  );

  const updateAnalysis = React.useCallback(
    (fn: (a: Analysis) => Analysis) => {
      setAnalysis((a) => {
        if (!a) return a;
        const next = fn(a);
        if (!demo) void persist(next);
        return next;
      });
    },
    [demo, persist],
  );

  const now = useNow();
  const ttl = settings.cacheTtlHours * 3_600_000;
  const stale = fromCache && cachedAt !== null && now - cachedAt > ttl;

  const value: RepoCtx = { owner, repo, status, analysis, progress, error, fromCache, cachedAt, stale, isDemo: demo, persisted, analyze, cancel, loadBranch, loadOlder, updateAnalysis };
  return <RepoContext.Provider value={value}>{children}</RepoContext.Provider>;
}

export function useRepo(): RepoCtx {
  const ctx = React.useContext(RepoContext);
  if (!ctx) throw new Error("useRepo must be used inside RepoProvider");
  return ctx;
}

/** Use inside pages rendered by RepoGate: the analysis is guaranteed. */
export function useAnalysis(): Analysis {
  const { analysis } = useRepo();
  if (!analysis) throw new Error("Analysis not ready");
  return analysis;
}
