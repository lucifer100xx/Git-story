import { z } from "zod";

/**
 * GitHub login rules: 1-39 chars, alphanumeric or single hyphens, cannot start
 * or end with a hyphen. Repository names: letters, digits, '.', '-', '_' up to
 * 100 chars, and never '.' or '..'.
 */
export const OWNER_RE = /^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$/;
export const REPO_RE = /^[A-Za-z0-9._-]{1,100}$/;

/** Reserved owner used for the bundled demo dataset. Impossible as a real GitHub login. */
export const DEMO_OWNER = "_demo";
export const DEMO_REPO = "aurora-notes";

export const ownerSchema = z.string().regex(OWNER_RE, "Invalid owner");
export const repoSchema = z
  .string()
  .regex(REPO_RE, "Invalid repository name")
  .refine((v) => v !== "." && v !== "..", "Invalid repository name");

/** Git refs we accept as query input: branch names, tags, SHAs. Conservative. */
export const refSchema = z
  .string()
  .min(1)
  .max(250)
  .regex(/^[A-Za-z0-9._\-/+@]+$/, "Invalid ref")
  .refine((v) => !v.includes("..") && !v.startsWith("/") && !v.endsWith("/") && !v.endsWith(".lock"), "Invalid ref");

export const shaSchema = z.string().regex(/^[0-9a-f]{7,40}$/i, "Invalid commit SHA");

export const pathSchema = z
  .string()
  .min(1)
  .max(1024)
  .refine((v) => !v.split("/").some((s) => s === ".." || s === "."), "Invalid path")
  .refine((v) => !/[\u0000-\u001f]/.test(v), "Invalid path");

export interface RepoRef {
  owner: string;
  repo: string;
}

/**
 * Parse anything a user might paste: `owner/repo`, `github.com/owner/repo`,
 * full URLs with extra path segments, `.git` suffixes, or SSH remotes.
 * Returns null for anything that is not unambiguously a github.com repository.
 */
export function parseRepoInput(raw: string): RepoRef | null {
  const input = raw.trim();
  if (!input || input.length > 300) return null;

  let path: string | null = null;

  const ssh = /^git@github\.com:([^\s]+)$/i.exec(input);
  if (ssh) {
    path = ssh[1];
  } else if (/^[a-z][a-z0-9+.-]*:\/\//i.test(input) || /^(www\.)?github\.com\//i.test(input)) {
    let url: URL;
    try {
      url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(input) ? input : `https://${input}`);
    } catch {
      return null;
    }
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    const host = url.hostname.toLowerCase();
    if (host !== "github.com" && host !== "www.github.com") return null;
    if (url.username || url.password || url.port) return null;
    path = url.pathname;
  } else if (/^[^/\s]+\/[^/\s]+\/?$/.test(input)) {
    path = input;
  } else {
    return null;
  }

  const parts = path.replace(/^\/+/, "").split("/").filter(Boolean);
  if (parts.length < 2) return null;
  const owner = parts[0];
  const repo = parts[1].replace(/\.git$/i, "");
  if (!OWNER_RE.test(owner) || !REPO_RE.test(repo) || repo === "." || repo === "..") return null;
  return { owner, repo };
}

export function isDemo(owner: string, repo?: string): boolean {
  return owner === DEMO_OWNER && (repo === undefined || repo === DEMO_REPO);
}

export function repoKey(owner: string, repo: string): string {
  return `${owner.toLowerCase()}/${repo.toLowerCase()}`;
}

/** Only allow same-origin relative paths for post-login redirects. */
export function safeReturnTo(value: string | null | undefined): string {
  if (!value) return "/";
  if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return "/";
  if (/[\u0000-\u001f\\]/.test(value)) return "/";
  try {
    const u = new URL(value, "http://localhost");
    if (u.origin !== "http://localhost") return "/";
    return u.pathname + u.search + u.hash;
  } catch {
    return "/";
  }
}
