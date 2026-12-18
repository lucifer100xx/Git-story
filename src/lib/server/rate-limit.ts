/**
 * Fixed-window limiter keyed by client identifier. In-memory, so it applies per
 * server instance. That is enough to stop a single client from draining the
 * shared GitHub quota; put a platform-level limiter in front for multi-region
 * deployments (documented in ARCHITECTURE.md).
 */
export class RateLimiter {
  private hits = new Map<string, { count: number; windowStart: number }>();

  constructor(
    private readonly limit: number,
    private readonly windowMs = 60_000,
    private readonly now: () => number = Date.now,
  ) {}

  check(key: string): { ok: boolean; remaining: number; retryAfterSec: number } {
    const t = this.now();
    let entry = this.hits.get(key);
    if (!entry || t - entry.windowStart >= this.windowMs) {
      entry = { count: 0, windowStart: t };
      this.hits.set(key, entry);
    }
    entry.count += 1;
    if (this.hits.size > 10_000) this.sweep(t);
    const ok = entry.count <= this.limit;
    return {
      ok,
      remaining: Math.max(0, this.limit - entry.count),
      retryAfterSec: ok ? 0 : Math.ceil((entry.windowStart + this.windowMs - t) / 1000),
    };
  }

  private sweep(t: number) {
    for (const [k, v] of this.hits) if (t - v.windowStart >= this.windowMs) this.hits.delete(k);
  }
}

export function clientKey(headers: Headers): string {
  const fwd = headers.get("x-forwarded-for");
  const ip = (fwd ? fwd.split(",")[0] : headers.get("x-real-ip"))?.trim();
  return ip && ip.length < 100 ? ip : "unknown";
}
