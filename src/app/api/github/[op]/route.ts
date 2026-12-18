import { NextResponse, type NextRequest } from "next/server";
import { isOpName, ops, type OpContext } from "@/lib/github/ops";
import { GitHubError } from "@/lib/github/upstream";
import { serverEnv } from "@/lib/server/env";
import { RateLimiter, clientKey } from "@/lib/server/rate-limit";
import { getAccessToken } from "@/lib/server/session";
import type { ApiErrorBody, ApiErrorCode } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

let limiter: RateLimiter | null = null;

function errorResponse(code: ApiErrorCode, message: string, status: number, extra?: { resetAt?: number; headers?: Record<string, string> }) {
  const body: ApiErrorBody = { error: { code, message, ...(extra?.resetAt ? { resetAt: extra.resetAt } : {}) } };
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store", ...extra?.headers } });
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ op: string }> }) {
  const { op } = await params;
  if (!isOpName(op)) return errorResponse("invalid_request", "Unknown operation.", 404);

  const env = serverEnv();
  limiter ??= new RateLimiter(env.apiRateLimitPerMinute);
  const rl = limiter.check(clientKey(request.headers));
  if (!rl.ok) {
    return errorResponse("too_many_requests", "Too many requests. Slow down and try again shortly.", 429, {
      headers: { "Retry-After": String(rl.retryAfterSec) },
    });
  }

  const raw = Object.fromEntries(request.nextUrl.searchParams.entries());
  const def = ops[op];
  const parsed = def.schema.safeParse(raw);
  if (!parsed.success) {
    return errorResponse("invalid_request", parsed.error.issues.map((i) => `${i.path.join(".") || "input"}: ${i.message}`).join("; "), 400);
  }

  const session = await getAccessToken();
  const ctx: OpContext = session
    ? { token: session.token, scope: "private", signal: request.signal }
    : { token: env.publicToken, scope: "public", signal: request.signal };

  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const result = await (def.run as (p: any, c: OpContext) => ReturnType<(typeof ops)["repo"]["run"]>)(parsed.data, ctx);
    return NextResponse.json(
      { data: result.data, meta: { rateLimit: result.rateLimit, cached: result.cached, scope: ctx.scope, ...(result.link ? { link: result.link } : {}) } },
      {
        headers: {
          // Authenticated responses must never be stored by shared caches or the browser's HTTP cache.
          "Cache-Control": ctx.scope === "private" ? "private, no-store" : "public, max-age=0, s-maxage=60, stale-while-revalidate=300",
          Vary: "Cookie",
        },
      },
    );
  } catch (err) {
    if (err instanceof GitHubError) {
      const status = err.code === "aborted" ? 499 : err.status;
      return errorResponse(err.code, err.message, status, { resetAt: err.resetAt });
    }
    console.error("[gitstory] unexpected error in op", op, err instanceof Error ? err.message : "unknown");
    return errorResponse("upstream_error", "Unexpected server error.", 500);
  }
}
