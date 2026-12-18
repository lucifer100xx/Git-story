import "server-only";
import { serverEnv } from "./env";

/**
 * CSRF guard for state-changing POST routes: the request must come from our
 * own origin. SameSite=Lax cookies already block most cross-site POSTs; this
 * is defense in depth.
 */
export function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  const expected = serverEnv().appUrl ?? new URL(request.url).origin;
  return origin === expected;
}
