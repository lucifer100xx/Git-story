import "server-only";
import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { serverEnv } from "./env";

/**
 * Stateless, encrypted session cookie.
 *
 * The GitHub user access token lives only inside an AES-256-GCM sealed,
 * HttpOnly cookie. Client JavaScript can never read it, it is never written to
 * localStorage, logs or the client bundle, and only server route handlers can
 * decrypt it with SESSION_SECRET.
 */

export const SESSION_COOKIE = "gs_session";
export const STATE_COOKIE = "gs_oauth_state";
const SESSION_MAX_AGE = 60 * 60 * 24 * 30; // 30 days upper bound; GitHub refresh tokens expire sooner.

export interface SessionUser {
  id: number;
  login: string;
  name: string | null;
  avatarUrl: string | null;
}

export interface Session {
  v: 1;
  accessToken: string;
  /** Epoch ms. Absent for non-expiring tokens. */
  accessTokenExpiresAt?: number;
  refreshToken?: string;
  refreshTokenExpiresAt?: number;
  user: SessionUser;
  createdAt: number;
}

function key(): Buffer {
  const secret = serverEnv().sessionSecret;
  if (!secret) throw new Error("SESSION_SECRET is not configured");
  return createHash("sha256").update(`gitstory-session:${secret}`).digest();
}

export function seal(value: unknown): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const plaintext = Buffer.from(JSON.stringify(value), "utf8");
  const enc = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [iv, tag, enc].map((b) => b.toString("base64url")).join(".");
}

export function unseal<T>(sealed: string | undefined | null): T | null {
  if (!sealed) return null;
  const parts = sealed.split(".");
  if (parts.length !== 3) return null;
  try {
    const [iv, tag, enc] = parts.map((p) => Buffer.from(p, "base64url"));
    if (iv.length !== 12 || tag.length !== 16) return null;
    const decipher = createDecipheriv("aes-256-gcm", key(), iv);
    decipher.setAuthTag(tag);
    const out = Buffer.concat([decipher.update(enc), decipher.final()]);
    return JSON.parse(out.toString("utf8")) as T;
  } catch {
    return null;
  }
}

export function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

export function cookieOptions(maxAge: number) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge,
  };
}

export async function readSession(): Promise<Session | null> {
  if (!serverEnv().authEnabled) return null;
  const jar = await cookies();
  const s = unseal<Session>(jar.get(SESSION_COOKIE)?.value);
  if (!s || s.v !== 1 || !s.accessToken) return null;
  if (s.refreshTokenExpiresAt && s.refreshTokenExpiresAt < Date.now()) return null;
  return s;
}

export async function writeSession(session: Session): Promise<void> {
  const jar = await cookies();
  jar.set(SESSION_COOKIE, seal(session), cookieOptions(SESSION_MAX_AGE));
}

export async function clearSession(): Promise<void> {
  const jar = await cookies();
  jar.set(SESSION_COOKIE, "", cookieOptions(0));
}

/**
 * Returns a usable access token, refreshing an expiring GitHub App user token
 * when needed. Returns null when there is no session or refresh failed.
 */
export async function getAccessToken(): Promise<{ token: string; user: SessionUser } | null> {
  const session = await readSession();
  if (!session) return null;
  const skew = 60_000;
  if (session.accessTokenExpiresAt && session.accessTokenExpiresAt - skew < Date.now()) {
    if (!session.refreshToken) {
      await clearSession();
      return null;
    }
    const { refreshAccessToken } = await import("./oauth");
    const refreshed = await refreshAccessToken(session.refreshToken);
    if (!refreshed) {
      await clearSession();
      return null;
    }
    const next: Session = { ...session, ...refreshed };
    try {
      await writeSession(next);
    } catch {
      // Cookies are read-only during render; the refreshed token is still used for this request.
    }
    return { token: next.accessToken, user: next.user };
  }
  return { token: session.accessToken, user: session.user };
}
