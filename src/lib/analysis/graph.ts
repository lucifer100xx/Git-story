import type { Commit } from "@/lib/types";

/**
 * Commit DAG layout built strictly from parent SHAs.
 *
 * Rows follow a topological order (children above parents, newest first among
 * ready commits). Lanes are assigned like `git log --graph`: each lane
 * "expects" a commit SHA; a commit takes the leftmost lane expecting it,
 * its first parent continues that lane, and additional parents (merges) get
 * their own lane. Parents outside the fetched data are marked as truncated;
 * no edge is ever drawn to a commit we have not seen.
 */

export interface GraphNode {
  sha: string;
  row: number;
  lane: number;
  parents: string[];
  /** Parents that exist in the data. */
  knownParents: string[];
  /** True when at least one parent was not fetched. */
  truncated: boolean;
  isMerge: boolean;
}

export interface GraphEdge {
  from: string;
  to: string;
  fromLane: number;
  toLane: number;
  fromRow: number;
  toRow: number;
  /** Edge from a merge commit to a non-first parent. */
  merge: boolean;
}

export interface GraphLayout {
  nodes: GraphNode[];
  edges: GraphEdge[];
  laneCount: number;
  byId: Map<string, GraphNode>;
}

/** Topological order, children before parents, preferring newer commits. */
export function topoOrder(commits: Pick<Commit, "sha" | "parents" | "committerDate">[]): string[] {
  const known = new Map(commits.map((c) => [c.sha, c]));
  const childCount = new Map<string, number>();
  for (const c of commits) for (const p of c.parents) if (known.has(p)) childCount.set(p, (childCount.get(p) ?? 0) + 1);
  const time = (sha: string) => Date.parse(known.get(sha)!.committerDate) || 0;

  // Simple binary heap keyed by commit time (max first), tie-break by sha for determinism.
  const heap: string[] = [];
  const less = (a: string, b: string) => {
    const ta = time(a);
    const tb = time(b);
    return ta !== tb ? ta > tb : a < b;
  };
  const push = (s: string) => {
    heap.push(s);
    let i = heap.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (!less(heap[i], heap[p])) break;
      [heap[i], heap[p]] = [heap[p], heap[i]];
      i = p;
    }
  };
  const pop = () => {
    const top = heap[0];
    const last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < heap.length && less(heap[l], heap[m])) m = l;
        if (r < heap.length && less(heap[r], heap[m])) m = r;
        if (m === i) break;
        [heap[i], heap[m]] = [heap[m], heap[i]];
        i = m;
      }
    }
    return top;
  };

  for (const c of commits) if (!childCount.get(c.sha)) push(c.sha);
  const out: string[] = [];
  while (heap.length) {
    const sha = pop();
    out.push(sha);
    for (const p of known.get(sha)!.parents) {
      if (!known.has(p)) continue;
      const n = (childCount.get(p) ?? 0) - 1;
      childCount.set(p, n);
      if (n === 0) push(p);
    }
  }
  return out;
}

export function layoutGraph(commits: Pick<Commit, "sha" | "parents" | "committerDate">[]): GraphLayout {
  const known = new Map(commits.map((c) => [c.sha, c]));
  const order = topoOrder(commits);
  const lanes: (string | null)[] = [];
  const nodes: GraphNode[] = [];
  const byId = new Map<string, GraphNode>();
  let laneCount = 0;

  const freeLane = () => {
    const idx = lanes.indexOf(null);
    if (idx !== -1) return idx;
    lanes.push(null);
    return lanes.length - 1;
  };

  order.forEach((sha, row) => {
    const c = known.get(sha)!;
    const expecting: number[] = [];
    lanes.forEach((s, i) => {
      if (s === sha) expecting.push(i);
    });
    const lane = expecting.length ? expecting[0] : freeLane();
    for (const i of expecting.slice(1)) lanes[i] = null;

    const knownParents = c.parents.filter((p) => known.has(p));
    const [firstParent, ...others] = c.parents;
    lanes[lane] = firstParent && known.has(firstParent) ? firstParent : null;
    for (const p of others) {
      if (!known.has(p)) continue;
      if (!lanes.includes(p)) lanes[freeLane()] = p;
    }
    // Trim trailing empty lanes so the graph stays narrow.
    while (lanes.length && lanes[lanes.length - 1] === null) lanes.pop();

    const node: GraphNode = { sha, row, lane, parents: c.parents, knownParents, truncated: knownParents.length < c.parents.length, isMerge: c.parents.length > 1 };
    nodes.push(node);
    byId.set(sha, node);
    laneCount = Math.max(laneCount, lane + 1, lanes.length);
  });

  const edges: GraphEdge[] = [];
  for (const n of nodes) {
    n.knownParents.forEach((p) => {
      const target = byId.get(p)!;
      edges.push({ from: n.sha, to: p, fromLane: n.lane, toLane: target.lane, fromRow: n.row, toRow: target.row, merge: n.parents.indexOf(p) > 0 });
    });
  }
  return { nodes, edges, laneCount, byId };
}

export interface ClusterRow {
  type: "commit" | "cluster";
  /** For commits: the sha. For clusters: id of the cluster. */
  id: string;
  shas: string[];
  lane: number;
  displayRow: number;
}

/**
 * Collapse long linear runs (one parent, one child, same lane, no refs) into
 * cluster rows. Purely presentational: the underlying edges are unchanged and
 * every collapsed commit can be expanded again.
 */
export function clusterRows(layout: GraphLayout, children: Map<string, string[]>, pinned: Set<string>, expanded: Set<string>, minRun = 6): ClusterRow[] {
  const rows: ClusterRow[] = [];
  const nodes = layout.nodes;
  let i = 0;
  const linear = (n: GraphNode) => n.parents.length === 1 && !n.truncated && (children.get(n.sha)?.length ?? 0) === 1 && !pinned.has(n.sha);
  while (i < nodes.length) {
    const n = nodes[i];
    if (linear(n)) {
      let j = i;
      while (j + 1 < nodes.length && linear(nodes[j + 1]) && nodes[j + 1].lane === n.lane && nodes[j].knownParents[0] === nodes[j + 1].sha) j++;
      const run = nodes.slice(i, j + 1);
      const id = `cluster:${run[0].sha}`;
      if (run.length >= minRun && !expanded.has(id)) {
        rows.push({ type: "cluster", id, shas: run.map((r) => r.sha), lane: n.lane, displayRow: rows.length });
        i = j + 1;
        continue;
      }
    }
    rows.push({ type: "commit", id: n.sha, shas: [n.sha], lane: n.lane, displayRow: rows.length });
    i++;
  }
  return rows;
}
