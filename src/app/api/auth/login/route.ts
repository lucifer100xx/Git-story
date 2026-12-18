import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { serverEnv } from "@/lib/server/env";
import { authorizeUrl, redirectUriFor } from "@/lib/server/oauth";
import { STATE_COOKIE, cookieOptions, seal } from "@/lib/server/session";
import { safeReturnTo } from "@/lib/validation/repo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  if (!serverEnv().authEnabled) {
    return NextResponse.redirect(new URL("/settings?auth=not-configured", request.url));
  }
  const state = randomBytes(24).toString("base64url");
  const returnTo = safeReturnTo(request.nextUrl.searchParams.get("returnTo"));
  const res = NextResponse.redirect(authorizeUrl(state, redirectUriFor(request.url)));
  res.cookies.set(STATE_COOKIE, seal({ state, returnTo, createdAt: Date.now() }), cookieOptions(600));
  res.headers.set("Cache-Control", "no-store");
  return res;
}
