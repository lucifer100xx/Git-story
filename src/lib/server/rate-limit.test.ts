import { describe, expect, it } from "vitest";
import { RateLimiter, clientKey } from "./rate-limit";

describe("RateLimiter", () => {
  it("limits per window", () => {
    let t = 0;
    const rl = new RateLimiter(2, 1000, () => t);
    expect(rl.check("a").ok).toBe(true);
    expect(rl.check("a").ok).toBe(true);
    const third = rl.check("a");
    expect(third.ok).toBe(false);
    expect(third.retryAfterSec).toBe(1);
    expect(rl.check("b").ok).toBe(true);
    t = 1000;
    expect(rl.check("a").ok).toBe(true);
  });
  it("reads the first forwarded address", () => {
    expect(clientKey(new Headers({ "x-forwarded-for": "1.2.3.4, 10.0.0.1" }))).toBe("1.2.3.4");
    expect(clientKey(new Headers())).toBe("unknown");
  });
});
