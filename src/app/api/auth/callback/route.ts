import { NextResponse, type NextRequest } from "next/server";
import { serverEnv } from "@/lib/server/env";
import { exchangeCode, fetchUser, redirectUriFor } from "@/lib/server/oauth";
import { STATE_COOKIE, cookieOptions, safeEqual, unseal, writeSession } from "@/lib/server/session";
import { safeReturnTo } from "@/lib/validation/repo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function fail(request: NextRequest, reason: string) {
  const res = NextResponse.redirect(new URL(`/settings?auth=${encodeURIComponent(reason)}`, request.url));
  res.cookies.set(STATE_COOKIE, "", cookieOptions(0));
  return res;
}

export async function GET(request: NextRequest) {
  if (!serverEnv().authEnabled) return fail(request, "not-configured");
  const code = request.nextUrl.searchParams.get("code");
  const state = request.nextUrl.searchParams.get("state");
  const stored = unseal<{ state: string; returnTo: string; createdAt: number }>(request.cookies.get(STATE_COOKIE)?.value);

  if (request.nextUrl.searchParams.get("error")) return fail(request, "denied");
  if (!code || !state || !stored || !safeEqual(state, stored.state) || Date.now() - stored.createdAt > 600_000) {
    return fail(request, "invalid-state");
  }
  if (code.length > 200) return fail(request, "invalid-code");

  const tokens = await exchangeCode(code, redirectUriFor(request.url));
  if (!tokens) return fail(request, "exchange-failed");
  const user = await fetchUser(tokens.accessToken);
  if (!user) return fail(request, "user-failed");

  await writeSession({ v: 1, ...tokens, user, createdAt: Date.now() });
  const res = NextResponse.redirect(new URL(safeReturnTo(stored.returnTo), request.url));
  res.cookies.set(STATE_COOKIE, "", cookieOptions(0));
  res.headers.set("Cache-Control", "no-store");
  return res;
}
