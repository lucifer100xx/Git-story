import "server-only";
import { createHash } from "node:crypto";
import type { ApiErrorCode, RateLimitInfo } from "@/lib/types";
import { InflightDeduper, LruCache } from "./cache";
import { parseRateLimit } from "./normalize";

/**
 * The only module that talks to api.github.com. Callers pass a path that was
 * assembled from validated, URL-encoded parts; this module re-checks that the
 * final URL still points at the GitHub API origin before sending anything, so
 * user input can never steer a request to another host (SSRF).
 */

export const GITHUB_API_ORIGIN = "https://api.github.com";

export class GitHubError extends Error {
  constructor(
    public code: ApiErrorCode,
    message: string,
    public status: number,
    public resetAt?: number,
  ) {
    super(message);
    this.name = "GitHubError";
  }
}

export interface RawResponse {
  status: number;
  json: unknown;
  link: string | null;
  etag: string | null;
  rateLimit: RateLimitInfo | null;
}

export interface RequestOptions {
  /** User token (private scope) or server public token. */
  token: string | null;
  /** "public" responses may be shared between visitors; "private" never are. */
  scope: "public" | "private";
  ttlMs: number;
  method?: "GET" | "POST";
  body?: unknown;
  accept?: string;
  signal?: AbortSignal;
}

const publicCache = new LruCache<RawResponse>();
const deduper = new InflightDeduper<{ res: RawResponse; cached: boolean }>();
let lastRateLimit: RateLimitInfo | null = null;

export function lastKnownRateLimit(): RateLimitInfo | null {
  return lastRateLimit;
}

export function buildApiUrl(path: string): URL {
  if (!path.startsWith("/") || path.startsWith("//")) throw new GitHubError("invalid_request", "Invalid upstream path", 400);
  const url = new URL(path, GITHUB_API_ORIGIN);
  if (url.origin !== GITHUB_API_ORIGIN || url.username || url.password) {
    throw new GitHubError("invalid_request", "Upstream host is not allowed", 400);
  }
  return url;
}

function tokenHash(token: string | null): string {
  return token ? createHash("sha256").update(token).digest("hex").slice(0, 16) : "anon";
}

function classify(status: number, json: unknown, headers: Headers): GitHubError {
  const message = typeof (json as { message?: unknown })?.message === "string" ? String((json as { message: string }).message) : "";
  const rl = parseRateLimit(headers);
  if ((status === 403 || status === 429) && (rl?.remaining === 0 || /rate limit/i.test(message))) {
    const retryAfter = Number(headers.get("retry-after"));
    const resetAt = rl?.reset ? rl.reset * 1000 : Number.isFinite(retryAfter) && retryAfter > 0 ? Date.now() + retryAfter * 1000 : undefined;
    return new GitHubError("rate_limited", "GitHub API rate limit reached. Try again later or sign in for a higher limit.", 429, resetAt);
  }
  if (status === 404) return new GitHubError("not_found", "Repository or resource not found, or you do not have access to it.", 404);
  if (status === 409 && /empty/i.test(message)) return new GitHubError("empty_repository", "This repository is empty.", 409);
  if (status === 401) return new GitHubError("unauthorized", "GitHub rejected the credentials. Sign in again.", 401);
  if (status === 451) return new GitHubError("unavailable", "This repository is unavailable for legal reasons.", 451);
  if (status === 403) return new GitHubError("forbidden", message ? `GitHub refused the request: ${message.slice(0, 200)}` : "GitHub refused the request.", 403);
  if (status === 422) return new GitHubError("invalid_request", "GitHub could not process this request.", 422);
  return new GitHubError("upstream_error", `GitHub responded with status ${status}.`, 502);
}

async function send(url: URL, opts: RequestOptions, etag: string | null): Promise<RawResponse | "not-modified"> {
  const headers: Record<string, string> = {
    Accept: opts.accept ?? "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "GitStory",
  };
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
  if (etag) headers["If-None-Match"] = etag;
  if (opts.body !== undefined) headers["Content-Type"] = "application/json";

  const timeout = AbortSignal.timeout(25_000);
  const signal = opts.signal ? AbortSignal.any([opts.signal, timeout]) : timeout;
  let res: Response;
  try {
    res = await fetch(url, {
      method: opts.method ?? "GET",
      headers,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      cache: "no-store",
      redirect: "error",
      signal,
    });
  } catch (err) {
    if (opts.signal?.aborted) throw new GitHubError("aborted", "Request cancelled.", 499);
    throw new GitHubError("upstream_error", err instanceof Error && err.name === "TimeoutError" ? "GitHub took too long to respond." : "Could not reach GitHub.", 502);
  }
  const rateLimit = parseRateLimit(res.headers);
  if (rateLimit) lastRateLimit = rateLimit;
  if (res.status === 304) return "not-modified";
  let json: unknown = null;
  if (res.status !== 204) {
    const text = await res.text();
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = null;
    }
  }
  if (res.status >= 400) throw classify(res.status, json, res.headers);
  return { status: res.status, json, link: res.headers.get("link"), etag: res.headers.get("etag"), rateLimit };
}

export async function githubRequest(path: string, opts: RequestOptions): Promise<{ res: RawResponse; cached: boolean }> {
  const url = buildApiUrl(path);
  const bodyKey = opts.body !== undefined ? createHash("sha256").update(JSON.stringify(opts.body)).digest("hex") : "";
  const baseKey = `${opts.method ?? "GET"} ${url.pathname}${url.search} ${bodyKey}`;

  if (opts.scope === "private") {
    // Never cached across users; only identical concurrent requests from the same token are merged.
    return deduper.run(`private:${tokenHash(opts.token)}:${baseKey}`, async () => {
      const res = await send(url, opts, null);
      if (res === "not-modified") throw new GitHubError("upstream_error", "Unexpected 304", 502);
      return { res, cached: false };
    });
  }

  const key = `public:${baseKey}`;
  const hit = publicCache.get(key);
  if (hit && publicCache.isFresh(hit)) return { res: hit.value, cached: true };

  return deduper.run(key, async () => {
    const res = await send(url, opts, hit?.etag ?? null);
    if (res === "not-modified" && hit) {
      // Conditional requests answered with 304 do not count against GitHub's rate limit.
      publicCache.touch(key, opts.ttlMs);
      return { res: hit.value, cached: true };
    }
    if (res === "not-modified") throw new GitHubError("upstream_error", "Unexpected 304", 502);
    const size = JSON.stringify(res.json ?? null).length;
    publicCache.set(key, res, { etag: res.etag, ttlMs: opts.ttlMs, size });
    return { res, cached: false };
  });
}
