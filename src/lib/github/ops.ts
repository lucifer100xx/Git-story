import "server-only";
import { z } from "zod";
import { ownerSchema, pathSchema, refSchema, repoSchema, shaSchema } from "@/lib/validation/repo";
import type { RateLimitInfo } from "@/lib/types";
import {
  normalizeBranch,
  normalizeCommit,
  normalizeContributor,
  normalizeFile,
  normalizeLanguages,
  normalizeRelease,
  normalizeRepo,
  normalizeTag,
  normalizeTree,
  parseLink,
} from "./normalize";
import { GitHubError, githubRequest } from "./upstream";

/**
 * The complete list of GitHub operations GitStory performs. Every op is a
 * read-only GET (GraphQL queries are fixed documents, never user supplied).
 * There is no generic pass-through: unknown ops are rejected.
 */

export interface OpContext {
  token: string | null;
  scope: "public" | "private";
  signal?: AbortSignal;
}

export interface OpResult {
  data: unknown;
  link?: { next: boolean; lastPage: number | null };
  cached: boolean;
  rateLimit: RateLimitInfo | null;
}

const MIN = 60_000;
const e = encodeURIComponent;
const repoPath = (p: { owner: string; repo: string }) => `/repos/${e(p.owner)}/${e(p.repo)}`;
const page = z.coerce.number().int().min(1).max(400).default(1);
const base = z.object({ owner: ownerSchema, repo: repoSchema });

async function get(path: string, ctx: OpContext, ttlMs: number) {
  return githubRequest(path, { token: ctx.token, scope: ctx.scope, ttlMs, signal: ctx.signal });
}

/**
 * Anonymous requests may run with a server-side token. Make sure that token can
 * never be used to read a private repository on behalf of an anonymous visitor.
 */
async function ensureVisible(p: { owner: string; repo: string }, ctx: OpContext) {
  if (ctx.scope === "private") return;
  const { res } = await get(repoPath(p), ctx, 10 * MIN);
  if ((res.json as { private?: boolean } | null)?.private !== false) {
    throw new GitHubError("not_found", "Repository not found. If it is private, sign in with GitHub to analyze it.", 404);
  }
}

function listOp<T>(schema: z.ZodType<T>, path: (p: T) => string, map: (x: unknown) => unknown, ttlMs = 10 * MIN) {
  return {
    schema,
    async run(p: T & { owner: string; repo: string }, ctx: OpContext): Promise<OpResult> {
      await ensureVisible(p, ctx);
      const { res, cached } = await get(path(p), ctx, ttlMs);
      const arr = Array.isArray(res.json) ? res.json : [];
      return { data: arr.map(map), link: parseLink(res.link), cached, rateLimit: res.rateLimit };
    },
  };
}

const commitsSchema = base.extend({
  page,
  sha: refSchema.optional(),
  path: pathSchema.optional(),
  since: z.iso.datetime().optional(),
  until: z.iso.datetime().optional(),
  perPage: z.coerce.number().int().min(1).max(100).default(100),
});

function commitsPath(p: z.infer<typeof commitsSchema>) {
  const q = new URLSearchParams({ per_page: String(p.perPage), page: String(p.page) });
  if (p.sha) q.set("sha", p.sha);
  if (p.path) q.set("path", p.path);
  if (p.since) q.set("since", p.since);
  if (p.until) q.set("until", p.until);
  return `${repoPath(p)}/commits?${q}`;
}

const HISTORY_QUERY = `query GitStoryHistory($owner: String!, $name: String!, $ref: String!, $after: String) {
  repository(owner: $owner, name: $name) {
    ref(qualifiedName: $ref) {
      target {
        ... on Commit {
          history(first: 100, after: $after) {
            pageInfo { hasNextPage endCursor }
            nodes { oid additions deletions changedFilesIfAvailable }
          }
        }
      }
    }
  }
}`;

export const ops = {
  repo: {
    schema: base,
    async run(p: z.infer<typeof base>, ctx: OpContext): Promise<OpResult> {
      const { res, cached } = await get(repoPath(p), ctx, 10 * MIN);
      const repo = normalizeRepo(res.json);
      if (ctx.scope === "public" && repo.private) {
        throw new GitHubError("not_found", "Repository not found. If it is private, sign in with GitHub to analyze it.", 404);
      }
      return { data: repo, cached, rateLimit: res.rateLimit };
    },
  },
  languages: {
    schema: base,
    async run(p: z.infer<typeof base>, ctx: OpContext): Promise<OpResult> {
      await ensureVisible(p, ctx);
      const { res, cached } = await get(`${repoPath(p)}/languages`, ctx, 60 * MIN);
      return { data: normalizeLanguages(res.json), cached, rateLimit: res.rateLimit };
    },
  },
  contributors: listOp(base.extend({ page }), (p) => `${repoPath(p)}/contributors?per_page=100&anon=0&page=${p.page}`, normalizeContributor, 30 * MIN),
  branches: listOp(base.extend({ page }), (p) => `${repoPath(p)}/branches?per_page=100&page=${p.page}`, normalizeBranch),
  tags: listOp(base.extend({ page }), (p) => `${repoPath(p)}/tags?per_page=100&page=${p.page}`, normalizeTag),
  releases: listOp(base.extend({ page }), (p) => `${repoPath(p)}/releases?per_page=100&page=${p.page}`, normalizeRelease, 15 * MIN),
  commits: listOp(commitsSchema, commitsPath, normalizeCommit, 5 * MIN),
  "commit-count": {
    schema: base.extend({ sha: refSchema }),
    async run(p: { owner: string; repo: string; sha: string }, ctx: OpContext): Promise<OpResult> {
      await ensureVisible(p, ctx);
      const { res, cached } = await get(`${repoPath(p)}/commits?per_page=1&sha=${e(p.sha)}`, ctx, 10 * MIN);
      const link = parseLink(res.link);
      const count = link.lastPage ?? (Array.isArray(res.json) ? res.json.length : 0);
      return { data: { count }, cached, rateLimit: res.rateLimit };
    },
  },
  commit: {
    schema: base.extend({ sha: shaSchema, patchFor: pathSchema.optional() }),
    async run(p: { owner: string; repo: string; sha: string; patchFor?: string }, ctx: OpContext): Promise<OpResult> {
      await ensureVisible(p, ctx);
      // Commit objects are immutable, so they can be cached for a long time.
      const { res, cached } = await get(`${repoPath(p)}/commits/${e(p.sha)}`, ctx, 24 * 60 * MIN);
      const commit = normalizeCommit(res.json);
      if (p.patchFor) {
        const raw = (res.json as { files?: unknown[] })?.files ?? [];
        const file = raw.map((f) => normalizeFile(f, p.patchFor)).find((f) => f.filename === p.patchFor) ?? null;
        return { data: { commit, file }, cached, rateLimit: res.rateLimit };
      }
      return { data: commit, cached, rateLimit: res.rateLimit };
    },
  },
  tree: {
    schema: base.extend({ sha: refSchema }),
    async run(p: { owner: string; repo: string; sha: string }, ctx: OpContext): Promise<OpResult> {
      await ensureVisible(p, ctx);
      const { res, cached } = await get(`${repoPath(p)}/git/trees/${e(p.sha)}?recursive=1`, ctx, 30 * MIN);
      return { data: normalizeTree(res.json), cached, rateLimit: res.rateLimit };
    },
  },
  history: {
    schema: base.extend({ ref: refSchema, after: z.string().max(200).regex(/^[A-Za-z0-9+/=_ -]+$/).optional() }),
    async run(p: { owner: string; repo: string; ref: string; after?: string }, ctx: OpContext): Promise<OpResult> {
      if (!ctx.token) throw new GitHubError("auth_required", "Line statistics need a GitHub token.", 401);
      await ensureVisible(p, ctx);
      const { res, cached } = await githubRequest("/graphql", {
        token: ctx.token,
        scope: ctx.scope,
        ttlMs: 10 * MIN,
        method: "POST",
        body: { query: HISTORY_QUERY, variables: { owner: p.owner, name: p.repo, ref: `refs/heads/${p.ref}`, after: p.after ?? null } },
        signal: ctx.signal,
      });
      const json = res.json as {
        errors?: { message: string }[];
        data?: { repository?: { ref?: { target?: { history?: { pageInfo: { hasNextPage: boolean; endCursor: string | null }; nodes: { oid: string; additions: number; deletions: number; changedFilesIfAvailable: number | null }[] } } } } };
      };
      if (json?.errors?.length && !json.data?.repository) throw new GitHubError("upstream_error", "GitHub GraphQL query failed.", 502);
      const history = json?.data?.repository?.ref?.target?.history;
      return {
        data: {
          hasNextPage: Boolean(history?.pageInfo.hasNextPage),
          endCursor: history?.pageInfo.endCursor ?? null,
          nodes: (history?.nodes ?? []).map((n) => ({ sha: n.oid, additions: n.additions, deletions: n.deletions, changedFiles: n.changedFilesIfAvailable })),
        },
        cached,
        rateLimit: res.rateLimit,
      };
    },
  },
  "user-repos": {
    schema: z.object({ page }),
    async run(p: { page: number }, ctx: OpContext): Promise<OpResult> {
      if (ctx.scope !== "private" || !ctx.token) throw new GitHubError("auth_required", "Sign in with GitHub to list your repositories.", 401);
      const { res } = await get(`/user/repos?per_page=100&sort=pushed&page=${p.page}`, ctx, 0);
      const arr = Array.isArray(res.json) ? res.json : [];
      return {
        data: arr.map((r) => {
          const n = normalizeRepo(r);
          return { owner: n.owner, name: n.name, fullName: n.fullName, private: n.private, description: n.description, pushedAt: n.pushedAt };
        }),
        link: parseLink(res.link),
        cached: false,
        rateLimit: res.rateLimit,
      };
    },
  },
  "rate-limit": {
    schema: z.object({}),
    async run(_p: object, ctx: OpContext): Promise<OpResult> {
      // /rate_limit does not count against the limit.
      const { res } = await get("/rate_limit", { ...ctx }, 0);
      const core = (res.json as { resources?: { core?: RateLimitInfo; graphql?: RateLimitInfo } })?.resources;
      return { data: { core: core?.core ?? null, graphql: core?.graphql ?? null }, cached: false, rateLimit: res.rateLimit };
    },
  },
} as const;

export type OpName = keyof typeof ops;

export function isOpName(name: string): name is OpName {
  return Object.prototype.hasOwnProperty.call(ops, name);
}
