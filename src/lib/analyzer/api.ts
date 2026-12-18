"use client";

import type { ApiErrorBody, ApiErrorCode, ApiOk } from "@/lib/types";

/** Client-side wrapper around GitStory's own /api/github/* endpoints. */

export class ApiError extends Error {
  constructor(
    public code: ApiErrorCode,
    message: string,
    public status: number,
    public resetAt?: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

const inflight = new Map<string, Promise<unknown>>();

export function buildApiPath(op: string, params: Record<string, string | number | undefined | null>): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== "") q.set(k, String(v));
  const qs = q.toString();
  return `/api/github/${encodeURIComponent(op)}${qs ? `?${qs}` : ""}`;
}

async function doFetch<T>(path: string, signal?: AbortSignal): Promise<ApiOk<T>> {
  let res: Response;
  try {
    res = await fetch(path, { signal, credentials: "same-origin", headers: { Accept: "application/json" } });
  } catch (err) {
    if (signal?.aborted || (err instanceof DOMException && err.name === "AbortError")) throw new ApiError("aborted", "Analysis cancelled.", 499);
    throw new ApiError("upstream_error", typeof navigator !== "undefined" && !navigator.onLine ? "You appear to be offline." : "Network error while contacting GitStory.", 0);
  }
  let json: unknown = null;
  try {
    json = await res.json();
  } catch {
    /* non-JSON */
  }
  if (!res.ok) {
    const e = (json as ApiErrorBody | null)?.error;
    throw new ApiError(e?.code ?? "upstream_error", e?.message ?? `Request failed (${res.status}).`, res.status, e?.resetAt);
  }
  return json as ApiOk<T>;
}

/**
 * GET with in-flight de-duplication. Callers with their own AbortSignal still
 * share the underlying request; aborting only rejects that caller's promise.
 */
export function apiGet<T>(op: string, params: Record<string, string | number | undefined | null>, signal?: AbortSignal): Promise<ApiOk<T>> {
  const path = buildApiPath(op, params);
  let p = inflight.get(path) as Promise<ApiOk<T>> | undefined;
  if (!p) {
    p = doFetch<T>(path).finally(() => inflight.delete(path));
    inflight.set(path, p);
  }
  if (!signal) return p;
  if (signal.aborted) return Promise.reject(new ApiError("aborted", "Analysis cancelled.", 499));
  return new Promise<ApiOk<T>>((resolve, reject) => {
    const onAbort = () => reject(new ApiError("aborted", "Analysis cancelled.", 499));
    signal.addEventListener("abort", onAbort, { once: true });
    p!.then(
      (v) => {
        signal.removeEventListener("abort", onAbort);
        resolve(v);
      },
      (e) => {
        signal.removeEventListener("abort", onAbort);
        reject(e);
      },
    );
  });
}

/** Run async tasks with bounded concurrency, stopping on abort. */
export async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T, index: number) => Promise<R>, signal?: AbortSignal): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      if (signal?.aborted) throw new ApiError("aborted", "Analysis cancelled.", 499);
      const i = next++;
      results[i] = await fn(items[i], i);
    }
  });
  await Promise.all(workers);
  return results;
}

export function describeError(err: unknown): { code: ApiErrorCode; message: string; resetAt?: number } {
  if (err instanceof ApiError) return { code: err.code, message: err.message, resetAt: err.resetAt };
  return { code: "upstream_error", message: err instanceof Error ? err.message : "Something went wrong." };
}
