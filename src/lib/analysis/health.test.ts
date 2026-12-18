import { describe, expect, it } from "vitest";
import { buildDemoAnalysis } from "@/lib/demo/demo-data";
import { healthChecks } from "./health";

describe("healthChecks", () => {
  const now = Date.UTC(2026, 5, 15);
  const a = buildDemoAnalysis(now);
  const checks = healthChecks(a, now);

  it("returns every documented check with a rule and a limitation", () => {
    expect(checks.map((c) => c.id)).toEqual(["activity", "consistency", "concentration", "releases", "docs", "tests", "ci"]);
    for (const c of checks) {
      expect(c.rule.length).toBeGreaterThan(10);
      expect(c.limitation.length).toBeGreaterThan(10);
    }
  });

  it("never counts more than 12 months in the consistency window", () => {
    const c = checks.find((x) => x.id === "consistency")!;
    const n = Number(c.value.split(" ")[0]);
    expect(n).toBeLessThanOrEqual(12);
    expect(c.evidence.length).toBe(n);
  });
});
