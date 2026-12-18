import "server-only";
import { serverEnv } from "./env";
import type { Session, SessionUser } from "./session";

/**
 * GitHub App user-to-server authorization.
 *
 * We use a GitHub App rather than a classic OAuth App on purpose: classic OAuth
 * Apps can only reach private repositories through the `repo` scope, which
 * grants write access. A GitHub App's permissions are fixed by its
 * configuration (we document Contents: read-only and Metadata: read-only), so
 * the resulting user token can read repositories the user installed the app
 * on and nothing more. No `scope` parameter is sent.
 */

const GITHUB_WEB = "https://github.com";
const GITHUB_API = "https://api.github.com";

export function authorizeUrl(state: string, redirectUri: string): string {
  const env = serverEnv();
  const u = new URL("/login/oauth/authorize", GITHUB_WEB);
  u.searchParams.set("client_id", env.githubClientId ?? "");
  u.searchParams.set("redirect_uri", redirectUri);
  u.searchParams.set("state", state);
  u.searchParams.set("allow_signup", "false");
  return u.toString();
}

interface TokenResponse {
  access_token?: string;
  expires_in?: number;
  refresh_token?: string;
  refresh_token_expires_in?: number;
  error?: string;
}

function tokenFields(json: TokenResponse): Pick<Session, "accessToken" | "accessTokenExpiresAt" | "refreshToken" | "refreshTokenExpiresAt"> | null {
  if (!json.access_token) return null;
  const now = Date.now();
  return {
    accessToken: json.access_token,
    accessTokenExpiresAt: json.expires_in ? now + json.expires_in * 1000 : undefined,
    refreshToken: json.refresh_token,
    refreshTokenExpiresAt: json.refresh_token_expires_in ? now + json.refresh_token_expires_in * 1000 : undefined,
  };
}

async function postToken(params: Record<string, string>): Promise<TokenResponse | null> {
  const env = serverEnv();
  if (!env.githubClientId || !env.githubClientSecret) return null;
  const body = new URLSearchParams({ client_id: env.githubClientId, client_secret: env.githubClientSecret, ...params });
  try {
    const res = await fetch(`${GITHUB_WEB}/login/oauth/access_token`, {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded" },
      body,
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
      // Credentials are attached: never follow a redirect to another host.
      redirect: "error",
    });
    if (!res.ok) return null;
    return (await res.json()) as TokenResponse;
  } catch {
    return null;
  }
}

export async function exchangeCode(code: string, redirectUri: string) {
  const json = await postToken({ code, redirect_uri: redirectUri });
  return json ? tokenFields(json) : null;
}

export async function refreshAccessToken(refreshToken: string) {
  const json = await postToken({ grant_type: "refresh_token", refresh_token: refreshToken });
  return json ? tokenFields(json) : null;
}

export async function fetchUser(token: string): Promise<SessionUser | null> {
  try {
    const res = await fetch(`${GITHUB_API}/user`, {
      headers: { Accept: "application/vnd.github+json", Authorization: `Bearer ${token}`, "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "GitStory" },
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
      // Credentials are attached: never follow a redirect to another host.
      redirect: "error",
    });
    if (!res.ok) return null;
    const u = (await res.json()) as { id: number; login: string; name: string | null; avatar_url: string | null };
    return { id: u.id, login: u.login, name: u.name, avatarUrl: u.avatar_url };
  } catch {
    return null;
  }
}

/** Revoke the user's authorization of this app (removes the connection on GitHub). */
export async function revokeGrant(token: string): Promise<boolean> {
  const env = serverEnv();
  if (!env.githubClientId || !env.githubClientSecret) return false;
  const basic = Buffer.from(`${env.githubClientId}:${env.githubClientSecret}`).toString("base64");
  try {
    const res = await fetch(`${GITHUB_API}/applications/${encodeURIComponent(env.githubClientId)}/grant`, {
      method: "DELETE",
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Basic ${basic}`,
        "Content-Type": "application/json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "GitStory",
      },
      body: JSON.stringify({ access_token: token }),
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
      // Credentials are attached: never follow a redirect to another host.
      redirect: "error",
    });
    return res.status === 204 || res.status === 404;
  } catch {
    return false;
  }
}

export function redirectUriFor(requestUrl: string): string {
  const env = serverEnv();
  const origin = env.appUrl ?? new URL(requestUrl).origin;
  return `${origin}/api/auth/callback`;
}
