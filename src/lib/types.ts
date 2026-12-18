/**
 * Shared data model. Everything in `Analysis` is raw, normalized repository
 * data. Derived views (story, health, stats) are recomputed from it with pure
 * functions in `src/lib/analysis`, so cached analyses stay deterministic.
 */

export const ANALYSIS_VERSION = 3;

export type Scope = "public" | "private" | "demo";

export interface RepoMeta {
  owner: string;
  name: string;
  fullName: string;
  description: string | null;
  htmlUrl: string;
  homepage: string | null;
  stars: number;
  forks: number;
  watchers: number;
  openIssues: number;
  defaultBranch: string;
  createdAt: string;
  updatedAt: string;
  pushedAt: string | null;
  private: boolean;
  archived: boolean;
  fork: boolean;
  license: string | null;
  topics: string[];
  sizeKb: number;
  ownerAvatar: string | null;
}

export interface FileChange {
  filename: string;
  status: string;
  additions: number;
  deletions: number;
  previousFilename?: string;
}

export interface Commit {
  sha: string;
  parents: string[];
  message: string;
  authorName: string;
  authorLogin: string | null;
  authorAvatar: string | null;
  /** Author date, ISO 8601. */
  date: string;
  committerDate: string;
  htmlUrl: string;
  additions?: number;
  deletions?: number;
  changedFiles?: number;
  /** Present only when commit details were fetched. */
  files?: FileChange[];
  /** True when the file list was truncated by GitHub (300 file cap). */
  filesTruncated?: boolean;
}

export interface Contributor {
  login: string;
  avatar: string | null;
  htmlUrl: string | null;
  contributions: number;
  type: string;
}

export interface Branch {
  name: string;
  sha: string;
  protected: boolean;
}

export interface Tag {
  name: string;
  sha: string;
}

export interface Release {
  id: number;
  tagName: string;
  name: string | null;
  body: string | null;
  draft: boolean;
  prerelease: boolean;
  createdAt: string;
  publishedAt: string | null;
  htmlUrl: string;
  author: string | null;
}

export interface TreeEntry {
  path: string;
  type: "blob" | "tree";
  size?: number;
}

export interface RepoTree {
  entries: TreeEntry[];
  truncated: boolean;
}

export interface RateLimitInfo {
  limit: number;
  remaining: number;
  reset: number;
  resource?: string;
}

export interface Coverage {
  /** Commits fetched from the default branch history. */
  commitsFetched: number;
  /** Total commits on the default branch, when GitHub reports it. */
  totalCommits: number | null;
  /** True when every commit on the default branch was fetched. */
  complete: boolean;
  commitLimit: number;
  /** Extra branches whose recent commits were loaded into the graph. */
  branchesLoaded: string[];
  branchesTotal: number;
  branchesComplete: boolean;
  /** Number of commits that have per-file change data. */
  fileDetailCommits: number;
  /** Where additions/deletions came from. */
  statsSource: "graphql" | "details" | "none";
  contributorsComplete: boolean;
  releasesComplete: boolean;
  tagsComplete: boolean;
  treeAvailable: boolean;
  treeTruncated: boolean;
  notes: string[];
}

export interface Analysis {
  version: number;
  id: string;
  scope: Scope;
  fetchedAt: string;
  durationMs: number;
  repo: RepoMeta;
  languages: Record<string, number>;
  contributors: Contributor[];
  branches: Branch[];
  tags: Tag[];
  releases: Release[];
  /** Newest first, de-duplicated, from the default branch plus loaded branches. */
  commits: Commit[];
  tree: RepoTree | null;
  coverage: Coverage;
  rateLimit: RateLimitInfo | null;
}

export type ApiErrorCode =
  | "invalid_request"
  | "not_found"
  | "rate_limited"
  | "unauthorized"
  | "forbidden"
  | "empty_repository"
  | "unavailable"
  | "auth_required"
  | "private_requires_auth"
  | "too_many_requests"
  | "upstream_error"
  | "aborted";

export interface ApiErrorBody {
  error: { code: ApiErrorCode; message: string; resetAt?: number };
}

export interface ApiOk<T> {
  data: T;
  meta: { rateLimit: RateLimitInfo | null; cached: boolean; scope: "public" | "private"; link?: { next: boolean; lastPage: number | null } };
}
