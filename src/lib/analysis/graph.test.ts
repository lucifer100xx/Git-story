import { describe, expect, it } from "vitest";
import { clusterRows, layoutGraph, topoOrder } from "./graph";

const mk = (sha: string, parents: string[], t: number) => ({ sha, parents, committerDate: new Date(t * 1000).toISOString() });

describe("commit graph", () => {
  // a <- b <- c (main), b <- x <- y (branch), m merges c and y
  const commits = [mk("m", ["c", "y"], 10), mk("y", ["x"], 9), mk("c", ["b"], 8), mk("x", ["b"], 7), mk("b", ["a"], 2), mk("a", [], 1)];

  it("orders children before parents", () => {
    const order = topoOrder(commits);
    const pos = new Map(order.map((s, i) => [s, i]));
    for (const c of commits) for (const p of c.parents) expect(pos.get(c.sha)!).toBeLessThan(pos.get(p)!);
  });

  it("builds edges only from real parent links", () => {
    const g = layoutGraph(commits);
    expect(g.edges.map((e) => `${e.from}->${e.to}`).sort()).toEqual(["b->a", "c->b", "m->c", "m->y", "x->b", "y->x"]);
    expect(g.edges.find((e) => e.from === "m" && e.to === "y")!.merge).toBe(true);
    expect(g.byId.get("m")!.lane).toBe(0);
    expect(g.byId.get("y")!.lane).not.toBe(g.byId.get("c")!.lane);
    expect(g.laneCount).toBe(2);
  });

  it("marks missing parents as truncated without inventing edges", () => {
    const g = layoutGraph([mk("z", ["unknown"], 5)]);
    expect(g.edges).toHaveLength(0);
    expect(g.byId.get("z")!.truncated).toBe(true);
  });

  it("clusters long linear runs", () => {
    const chain = Array.from({ length: 10 }, (_, i) => mk(`c${i}`, i < 9 ? [`c${i + 1}`] : [], 100 - i));
    const g = layoutGraph(chain);
    const children = new Map<string, string[]>();
    for (const c of chain) for (const p of c.parents) children.set(p, [...(children.get(p) ?? []), c.sha]);
    const rows = clusterRows(g, children, new Set(["c0"]), new Set(), 4);
    expect(rows[0]).toMatchObject({ type: "commit", id: "c0" });
    expect(rows[1].type).toBe("cluster");
    expect(rows.reduce((n, r) => n + r.shas.length, 0)).toBe(10);
  });
});
