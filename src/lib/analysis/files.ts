import type { Analysis, TreeEntry } from "@/lib/types";
import { type Derived, derive } from "./derive";

export interface FileStat {
  path: string;
  commits: number;
  additions: number;
  deletions: number;
  authors: Map<string, number>;
  first: number;
  last: number;
  added: boolean;
  removed: boolean;
  renamedFrom: string[];
  existsNow: boolean | null;
}

export interface DirStat {
  path: string;
  commits: number;
  files: number;
  additions: number;
  deletions: number;
}

export interface FileStats {
  files: FileStat[];
  dirs: DirStat[];
  sampleSize: number;
  totalAnalyzed: number;
}

/** Aggregate per-file statistics from commits that have file details. */
export function fileStats(analysis: Analysis, dIn?: Derived): FileStats {
  const d = dIn ?? derive(analysis);
  const inTree = analysis.tree ? new Set(analysis.tree.entries.filter((e) => e.type === "blob").map((e) => e.path)) : null;
  const map = new Map<string, FileStat>();
  let sample = 0;
  for (const c of d.main) {
    if (!c.files) continue;
    sample++;
    for (const f of c.files) {
      let s = map.get(f.filename);
      if (!s) {
        s = { path: f.filename, commits: 0, additions: 0, deletions: 0, authors: new Map(), first: c.time, last: c.time, added: false, removed: false, renamedFrom: [], existsNow: inTree ? inTree.has(f.filename) : null };
        map.set(f.filename, s);
      }
      s.commits++;
      s.additions += f.additions;
      s.deletions += f.deletions;
      s.authors.set(c.authorDisplay, (s.authors.get(c.authorDisplay) ?? 0) + 1);
      s.first = Math.min(s.first, c.time);
      s.last = Math.max(s.last, c.time);
      if (f.status === "added") s.added = true;
      if (f.status === "removed") s.removed = true;
      if (f.status === "renamed" && f.previousFilename && !s.renamedFrom.includes(f.previousFilename)) s.renamedFrom.push(f.previousFilename);
    }
  }
  const files = [...map.values()].sort((a, b) => b.commits - a.commits || b.additions + b.deletions - (a.additions + a.deletions) || a.path.localeCompare(b.path));

  const dirMap = new Map<string, DirStat>();
  for (const f of files) {
    const parts = f.path.split("/");
    for (let depth = 1; depth < parts.length; depth++) {
      const dir = parts.slice(0, depth).join("/");
      const ds = dirMap.get(dir) ?? { path: dir, commits: 0, files: 0, additions: 0, deletions: 0 };
      ds.commits += f.commits;
      ds.files++;
      ds.additions += f.additions;
      ds.deletions += f.deletions;
      dirMap.set(dir, ds);
    }
  }
  return { files, dirs: [...dirMap.values()].sort((a, b) => b.commits - a.commits), sampleSize: sample, totalAnalyzed: d.main.length };
}

export interface TreeNode {
  name: string;
  path: string;
  type: "blob" | "tree";
  size?: number;
  children: TreeNode[];
  changes: number;
}

/** Build a nested tree from the flat git tree, annotated with change counts. */
export function buildTree(entries: TreeEntry[], changes: Map<string, number>): TreeNode {
  const root: TreeNode = { name: "", path: "", type: "tree", children: [], changes: 0 };
  const dirs = new Map<string, TreeNode>([["", root]]);
  const sorted = [...entries].sort((a, b) => a.path.localeCompare(b.path));
  const ensureDir = (path: string): TreeNode => {
    const existing = dirs.get(path);
    if (existing) return existing;
    const idx = path.lastIndexOf("/");
    const parent = ensureDir(idx === -1 ? "" : path.slice(0, idx));
    const node: TreeNode = { name: path.slice(idx + 1), path, type: "tree", children: [], changes: 0 };
    parent.children.push(node);
    dirs.set(path, node);
    return node;
  };
  for (const e of sorted) {
    if (e.type === "tree") {
      ensureDir(e.path);
      continue;
    }
    const idx = e.path.lastIndexOf("/");
    const parent = ensureDir(idx === -1 ? "" : e.path.slice(0, idx));
    parent.children.push({ name: e.path.slice(idx + 1), path: e.path, type: "blob", size: e.size, children: [], changes: changes.get(e.path) ?? 0 });
  }
  const sum = (n: TreeNode): number => {
    if (n.type === "blob") return n.changes;
    n.children.sort((a, b) => (a.type === b.type ? a.name.localeCompare(b.name) : a.type === "tree" ? -1 : 1));
    n.changes = n.children.reduce((acc, c) => acc + sum(c), 0);
    return n.changes;
  };
  sum(root);
  return root;
}
