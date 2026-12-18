"use client";

import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import type { Analysis, Commit, Scope } from "@/lib/types";
import { ANALYSIS_VERSION } from "@/lib/types";

/**
 * Local-only persistence (IndexedDB). Nothing here leaves the browser.
 * Private-repository analyses are only written when the user opts in.
 */

export interface StoredAnalysis {
  id: string;
  key: string;
  scope: Scope;
  savedAt: number;
  sizeBytes: number;
  pinned: boolean;
  analysis: Analysis;
}

export interface HistoryEntry {
  key: string;
  owner: string;
  repo: string;
  fullName: string;
  description: string | null;
  language: string | null;
  stars: number;
  scope: Scope;
  analyzedAt: number;
}

export interface FavoriteEntry {
  key: string;
  owner: string;
  repo: string;
  fullName: string;
  description: string | null;
  addedAt: number;
}

interface GitStoryDB extends DBSchema {
  analyses: { key: string; value: StoredAnalysis; indexes: { savedAt: number } };
  history: { key: string; value: HistoryEntry; indexes: { analyzedAt: number } };
  favorites: { key: string; value: FavoriteEntry };
  commitDetails: { key: string; value: { id: string; repoId: string; savedAt: number; commit: Commit } ; indexes: { repoId: string } };
}

const MAX_UNPINNED_ANALYSES = 25;
const MAX_HISTORY = 50;
let dbPromise: Promise<IDBPDatabase<GitStoryDB>> | null = null;

export function idbAvailable(): boolean {
  return typeof indexedDB !== "undefined";
}

function db() {
  if (!dbPromise) {
    dbPromise = openDB<GitStoryDB>("gitstory", 1, {
      upgrade(d) {
        const a = d.createObjectStore("analyses", { keyPath: "id" });
        a.createIndex("savedAt", "savedAt");
        const h = d.createObjectStore("history", { keyPath: "key" });
        h.createIndex("analyzedAt", "analyzedAt");
        d.createObjectStore("favorites", { keyPath: "key" });
        const c = d.createObjectStore("commitDetails", { keyPath: "id" });
        c.createIndex("repoId", "repoId");
      },
    });
  }
  return dbPromise;
}

export const analysisId = (scope: Scope, owner: string, repo: string) => `${scope}:${owner.toLowerCase()}/${repo.toLowerCase()}`;

export async function getCachedAnalysis(owner: string, repo: string): Promise<StoredAnalysis | null> {
  if (!idbAvailable()) return null;
  const d = await db();
  for (const scope of ["public", "private"] as const) {
    const hit = await d.get("analyses", analysisId(scope, owner, repo));
    if (hit && hit.analysis.version === ANALYSIS_VERSION) return hit;
  }
  return null;
}

export async function putAnalysis(analysis: Analysis, opts: { allowPrivate: boolean }): Promise<boolean> {
  if (!idbAvailable() || analysis.scope === "demo") return false;
  if (analysis.scope === "private" && !opts.allowPrivate) return false;
  const d = await db();
  const existing = await d.get("analyses", analysis.id);
  const record: StoredAnalysis = {
    id: analysis.id,
    key: `${analysis.repo.owner}/${analysis.repo.name}`.toLowerCase(),
    scope: analysis.scope,
    savedAt: Date.now(),
    sizeBytes: JSON.stringify(analysis).length,
    pinned: existing?.pinned ?? false,
    analysis,
  };
  await d.put("analyses", record);
  await evict();
  return true;
}

async function evict() {
  const d = await db();
  const all = await d.getAllFromIndex("analyses", "savedAt");
  const unpinned = all.filter((a) => !a.pinned);
  const excess = unpinned.length - MAX_UNPINNED_ANALYSES;
  for (let i = 0; i < excess; i++) await d.delete("analyses", unpinned[i].id);
}

export async function listAnalyses(): Promise<Omit<StoredAnalysis, "analysis">[]> {
  if (!idbAvailable()) return [];
  const d = await db();
  const all = await d.getAll("analyses");
  return all.map((r) => ({ id: r.id, key: r.key, scope: r.scope, savedAt: r.savedAt, sizeBytes: r.sizeBytes, pinned: r.pinned })).sort((a, b) => b.savedAt - a.savedAt);
}

export async function setPinned(id: string, pinned: boolean) {
  const d = await db();
  const rec = await d.get("analyses", id);
  if (rec) await d.put("analyses", { ...rec, pinned });
}

export async function deleteAnalysis(id: string) {
  const d = await db();
  await d.delete("analyses", id);
  const tx = d.transaction("commitDetails", "readwrite");
  for (const key of await tx.store.index("repoId").getAllKeys(id)) await tx.store.delete(key);
  await tx.done;
}

export async function recordHistory(a: Analysis) {
  if (!idbAvailable() || a.scope === "demo") return;
  const d = await db();
  const langs = Object.entries(a.languages).sort((x, y) => y[1] - x[1]);
  await d.put("history", {
    key: `${a.repo.owner}/${a.repo.name}`.toLowerCase(),
    owner: a.repo.owner,
    repo: a.repo.name,
    fullName: a.repo.fullName,
    description: a.scope === "private" ? null : a.repo.description,
    language: langs[0]?.[0] ?? null,
    stars: a.repo.stars,
    scope: a.scope,
    analyzedAt: Date.now(),
  });
  const all = await d.getAllFromIndex("history", "analyzedAt");
  for (let i = 0; i < all.length - MAX_HISTORY; i++) await d.delete("history", all[i].key);
}

export async function listHistory(): Promise<HistoryEntry[]> {
  if (!idbAvailable()) return [];
  const d = await db();
  return (await d.getAll("history")).sort((a, b) => b.analyzedAt - a.analyzedAt);
}

export async function deleteHistory(key: string) {
  await (await db()).delete("history", key);
}

export async function listFavorites(): Promise<FavoriteEntry[]> {
  if (!idbAvailable()) return [];
  return (await (await db()).getAll("favorites")).sort((a, b) => b.addedAt - a.addedAt);
}

export async function isFavorite(owner: string, repo: string): Promise<boolean> {
  if (!idbAvailable()) return false;
  return Boolean(await (await db()).get("favorites", `${owner}/${repo}`.toLowerCase()));
}

export async function setFavorite(entry: Omit<FavoriteEntry, "key" | "addedAt">, on: boolean) {
  const d = await db();
  const key = `${entry.owner}/${entry.repo}`.toLowerCase();
  if (on) await d.put("favorites", { ...entry, key, addedAt: Date.now() });
  else await d.delete("favorites", key);
}

export async function getCommitDetail(repoId: string, sha: string): Promise<Commit | null> {
  if (!idbAvailable()) return null;
  return (await (await db()).get("commitDetails", `${repoId}:${sha}`))?.commit ?? null;
}

export async function putCommitDetail(repoId: string, scope: Scope, commit: Commit, allowPrivate: boolean) {
  if (!idbAvailable() || scope === "demo" || (scope === "private" && !allowPrivate)) return;
  await (await db()).put("commitDetails", { id: `${repoId}:${commit.sha}`, repoId, savedAt: Date.now(), commit });
}

export async function storageEstimate(): Promise<{ usage: number | null; quota: number | null }> {
  if (typeof navigator === "undefined" || !navigator.storage?.estimate) return { usage: null, quota: null };
  const e = await navigator.storage.estimate();
  return { usage: e.usage ?? null, quota: e.quota ?? null };
}

/** Remove every cached analysis and commit detail, keeping favorites and history. */
export async function clearCache() {
  if (!idbAvailable()) return;
  const d = await db();
  await d.clear("analyses");
  await d.clear("commitDetails");
}

/** Delete everything GitStory stored in this browser. */
export async function deleteAllLocalData() {
  if (idbAvailable()) {
    const d = await db();
    await Promise.all([d.clear("analyses"), d.clear("commitDetails"), d.clear("history"), d.clear("favorites")]);
  }
  try {
    for (const k of Object.keys(window.localStorage)) if (k.startsWith("gitstory:")) window.localStorage.removeItem(k);
  } catch {
    /* ignore */
  }
  if ("caches" in window) {
    for (const name of await caches.keys()) if (name.startsWith("gitstory")) await caches.delete(name);
  }
}

/** Remove private-scope data, used when the user signs out or disconnects. */
export async function deletePrivateData() {
  if (!idbAvailable()) return;
  const d = await db();
  for (const a of await d.getAll("analyses")) if (a.scope === "private") await deleteAnalysis(a.id);
  for (const h of await d.getAll("history")) if (h.scope === "private") await d.delete("history", h.key);
}
