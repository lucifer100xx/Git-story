import type { Branch, Commit, Contributor, FileChange, RateLimitInfo, Release, RepoMeta, RepoTree, Tag } from "@/lib/types";

/* eslint-disable @typescript-eslint/no-explicit-any */
// Raw GitHub payloads are untyped JSON; every normalizer copies only the fields
// GitStory needs, coercing types defensively.

const str = (v: unknown): string | null => (typeof v === "string" ? v : null);
const num = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : 0);
const MAX_MESSAGE = 8000;
const MAX_BODY = 60_000;

export function normalizeRepo(r: any): RepoMeta {
  return {
    owner: String(r?.owner?.login ?? ""),
    name: String(r?.name ?? ""),
    fullName: String(r?.full_name ?? ""),
    description: str(r?.description),
    htmlUrl: String(r?.html_url ?? ""),
    homepage: str(r?.homepage) || null,
    stars: num(r?.stargazers_count),
    forks: num(r?.forks_count),
    watchers: num(r?.subscribers_count ?? r?.watchers_count),
    openIssues: num(r?.open_issues_count),
    defaultBranch: String(r?.default_branch ?? "main"),
    createdAt: String(r?.created_at ?? ""),
    updatedAt: String(r?.updated_at ?? ""),
    pushedAt: str(r?.pushed_at),
    private: Boolean(r?.private),
    archived: Boolean(r?.archived),
    fork: Boolean(r?.fork),
    license: str(r?.license?.spdx_id) && r.license.spdx_id !== "NOASSERTION" ? r.license.spdx_id : str(r?.license?.name),
    topics: Array.isArray(r?.topics) ? r.topics.filter((t: unknown) => typeof t === "string").slice(0, 30) : [],
    sizeKb: num(r?.size),
    ownerAvatar: str(r?.owner?.avatar_url),
  };
}

export function normalizeLanguages(r: any): Record<string, number> {
  const out: Record<string, number> = {};
  if (r && typeof r === "object") {
    for (const [k, v] of Object.entries(r)) if (typeof v === "number") out[k.slice(0, 80)] = v;
  }
  return out;
}

export function normalizeContributor(c: any): Contributor {
  return {
    login: String(c?.login ?? c?.name ?? "anonymous"),
    avatar: str(c?.avatar_url),
    htmlUrl: str(c?.html_url),
    contributions: num(c?.contributions),
    type: String(c?.type ?? "User"),
  };
}

export function normalizeBranch(b: any): Branch {
  return { name: String(b?.name ?? ""), sha: String(b?.commit?.sha ?? ""), protected: Boolean(b?.protected) };
}

export function normalizeTag(t: any): Tag {
  return { name: String(t?.name ?? ""), sha: String(t?.commit?.sha ?? "") };
}

export function normalizeRelease(r: any): Release {
  return {
    id: num(r?.id),
    tagName: String(r?.tag_name ?? ""),
    name: str(r?.name),
    body: typeof r?.body === "string" ? r.body.slice(0, MAX_BODY) : null,
    draft: Boolean(r?.draft),
    prerelease: Boolean(r?.prerelease),
    createdAt: String(r?.created_at ?? ""),
    publishedAt: str(r?.published_at),
    htmlUrl: String(r?.html_url ?? ""),
    author: str(r?.author?.login),
  };
}

export function normalizeFile(f: any, includePatchFor?: string): FileChange & { patch?: string } {
  const out: FileChange & { patch?: string } = {
    filename: String(f?.filename ?? ""),
    status: String(f?.status ?? "modified"),
    additions: num(f?.additions),
    deletions: num(f?.deletions),
  };
  if (typeof f?.previous_filename === "string") out.previousFilename = f.previous_filename;
  if (includePatchFor && out.filename === includePatchFor && typeof f?.patch === "string") out.patch = f.patch.slice(0, 100_000);
  return out;
}

export function normalizeCommit(c: any): Commit {
  const commit: Commit = {
    sha: String(c?.sha ?? ""),
    parents: Array.isArray(c?.parents) ? c.parents.map((p: any) => String(p?.sha ?? "")).filter(Boolean) : [],
    message: String(c?.commit?.message ?? "").slice(0, MAX_MESSAGE),
    authorName: String(c?.commit?.author?.name ?? c?.author?.login ?? "Unknown"),
    authorLogin: str(c?.author?.login),
    authorAvatar: str(c?.author?.avatar_url),
    date: String(c?.commit?.author?.date ?? c?.commit?.committer?.date ?? ""),
    committerDate: String(c?.commit?.committer?.date ?? c?.commit?.author?.date ?? ""),
    htmlUrl: String(c?.html_url ?? ""),
  };
  if (c?.stats) {
    commit.additions = num(c.stats.additions);
    commit.deletions = num(c.stats.deletions);
  }
  if (Array.isArray(c?.files)) {
    commit.files = c.files.slice(0, 300).map((f: any) => normalizeFile(f));
    commit.changedFiles = c.files.length;
    commit.filesTruncated = c.files.length >= 300;
  }
  return commit;
}

export function normalizeTree(t: any, maxEntries = 60_000): RepoTree {
  const raw: any[] = Array.isArray(t?.tree) ? t.tree : [];
  const entries = raw
    .filter((e) => e?.type === "blob" || e?.type === "tree")
    .slice(0, maxEntries)
    .map((e) => ({ path: String(e.path), type: e.type as "blob" | "tree", ...(typeof e.size === "number" ? { size: e.size } : {}) }));
  return { entries, truncated: Boolean(t?.truncated) || raw.length > maxEntries };
}

export function parseRateLimit(headers: Headers): RateLimitInfo | null {
  const limit = headers.get("x-ratelimit-limit");
  const remaining = headers.get("x-ratelimit-remaining");
  const reset = headers.get("x-ratelimit-reset");
  if (limit === null || remaining === null) return null;
  return { limit: Number(limit), remaining: Number(remaining), reset: Number(reset ?? 0), resource: headers.get("x-ratelimit-resource") ?? undefined };
}

/** Parse RFC 5988 Link header into rel -> page number. */
export function parseLink(header: string | null): { next: boolean; lastPage: number | null } {
  if (!header) return { next: false, lastPage: null };
  let next = false;
  let lastPage: number | null = null;
  for (const part of header.split(",")) {
    const m = /<([^>]+)>\s*;\s*rel="([^"]+)"/.exec(part.trim());
    if (!m) continue;
    const [, url, rel] = m;
    if (rel === "next") next = true;
    if (rel === "last") {
      try {
        const p = Number(new URL(url).searchParams.get("page"));
        if (Number.isFinite(p) && p > 0) lastPage = p;
      } catch {
        /* ignore */
      }
    }
  }
  return { next, lastPage };
}
