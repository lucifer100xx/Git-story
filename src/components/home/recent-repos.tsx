"use client";

import * as React from "react";
import Link from "next/link";
import { Clock, Lock, Star } from "lucide-react";
import { listFavorites, listHistory, type FavoriteEntry, type HistoryEntry } from "@/lib/storage/db";
import { ago, compact } from "@/lib/format";

export function RecentRepos() {
  const [history, setHistory] = React.useState<HistoryEntry[] | null>(null);
  const [favorites, setFavorites] = React.useState<FavoriteEntry[]>([]);
  React.useEffect(() => {
    void listHistory().then(setHistory).catch(() => setHistory([]));
    void listFavorites().then(setFavorites).catch(() => undefined);
  }, []);
  if (history === null) return null;
  const favKeys = new Set(favorites.map((f) => f.key));
  if (history.length === 0) {
    return <p className="text-sm text-muted-foreground">Repositories you analyze will show up here. They are stored only in this browser.</p>;
  }
  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {history.slice(0, 6).map((h) => (
        <li key={h.key}>
          <Link
            href={`/r/${encodeURIComponent(h.owner)}/${encodeURIComponent(h.repo)}`}
            className="group flex h-full flex-col rounded-xl border border-border bg-card p-4 shadow-soft transition-all hover:-translate-y-0.5 hover:shadow-lift"
          >
            <span className="flex items-center gap-2 font-medium">
              <span className="truncate">{h.fullName}</span>
              {h.scope === "private" && <Lock className="size-3.5 text-muted-foreground" aria-label="Private" />}
              {favKeys.has(h.key) && <Star className="size-3.5 fill-primary text-primary" aria-label="Favorite" />}
            </span>
            {h.description && <span className="mt-1 line-clamp-2 text-sm text-muted-foreground">{h.description}</span>}
            <span className="mt-auto flex items-center gap-3 pt-3 text-xs text-muted-foreground">
              {h.language && <span>{h.language}</span>}
              <span className="inline-flex items-center gap-1">
                <Star className="size-3" /> {compact(h.stars)}
              </span>
              <span className="ml-auto inline-flex items-center gap-1">
                <Clock className="size-3" /> {ago(h.analyzedAt)}
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
