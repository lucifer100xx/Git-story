"use client";

import * as React from "react";
import Link from "next/link";
import { History, Star, Trash2, WifiOff } from "lucide-react";
import { EmptyState, PageHeader, SectionTitle } from "@/components/common";
import { Button } from "@/components/ui/button";
import { deleteHistory, listFavorites, listHistory, setFavorite, type FavoriteEntry, type HistoryEntry } from "@/lib/storage/db";
import { ago, compact } from "@/lib/format";
import { SavedAnalysesList, useSavedAnalyses } from "./local-data";

export function SavedPage() {
  const [favorites, setFavorites] = React.useState<FavoriteEntry[] | null>(null);
  const [history, setHistory] = React.useState<HistoryEntry[] | null>(null);
  const saved = useSavedAnalyses();

  const fetchAll = () => Promise.all([listFavorites().catch(() => []), listHistory().catch(() => [])]);
  const load = async () => {
    const [f, h] = await fetchAll();
    setFavorites(f);
    setHistory(h);
  };
  React.useEffect(() => {
    let alive = true;
    Promise.all([listFavorites().catch(() => []), listHistory().catch(() => [])]).then(([f, h]) => {
      if (!alive) return;
      setFavorites(f);
      setHistory(h);
    });
    return () => {
      alive = false;
    };
  }, []);

  return (
    <div className="mx-auto w-full max-w-[1100px] px-4 py-8 sm:px-8">
      <PageHeader eyebrow="Library" title="Saved repositories" description="Favorites, reports you can open offline, and what you analyzed recently. All of it lives in this browser only." />

      <section className="mb-10" aria-labelledby="fav-h">
        <SectionTitle>
          <span id="fav-h" className="inline-flex items-center gap-2">
            <Star className="size-4 text-primary" /> Favorites
          </span>
        </SectionTitle>
        {favorites === null ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : favorites.length === 0 ? (
          <EmptyState icon={Star} title="No favorites yet">
            Use the star on any repository page to keep it here.
          </EmptyState>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {favorites.map((f) => (
              <li key={f.key} className="flex items-start gap-3 rounded-xl border border-border bg-card p-4 shadow-soft">
                <div className="min-w-0 flex-1">
                  <Link href={`/r/${f.owner}/${f.repo}`} className="font-serif text-lg font-semibold hover:text-primary">
                    {f.fullName}
                  </Link>
                  {f.description && <p className="line-clamp-2 text-sm text-muted-foreground">{f.description}</p>}
                </div>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Remove ${f.fullName} from favorites`}
                  onClick={async () => {
                    await setFavorite({ owner: f.owner, repo: f.repo, fullName: f.fullName, description: f.description }, false);
                    await load();
                  }}
                >
                  <Trash2 />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mb-10" aria-labelledby="off-h">
        <SectionTitle>
          <span id="off-h" className="inline-flex items-center gap-2">
            <WifiOff className="size-4 text-secondary" /> Available offline
          </span>
        </SectionTitle>
        <p className="mb-3 text-sm text-muted-foreground">Public reports are kept automatically (up to 25, plus any you pin). Private reports are stored only if you turn that on in Settings.</p>
        <SavedAnalysesList
          items={saved.items}
          reload={saved.reload}
          empty={
            <EmptyState icon={WifiOff} title="Nothing cached yet">
              Analyze a public repository and its report will open here even without a connection.
            </EmptyState>
          }
        />
      </section>

      <section aria-labelledby="hist-h">
        <SectionTitle>
          <span id="hist-h" className="inline-flex items-center gap-2">
            <History className="size-4 text-muted-foreground" /> Recent history
          </span>
        </SectionTitle>
        {history === null ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : history.length === 0 ? (
          <EmptyState icon={History} title="No history yet">
            Repositories you analyze will be listed here.
          </EmptyState>
        ) : (
          <ul className="divide-y divide-border rounded-xl border border-border bg-card">
            {history.map((h) => (
              <li key={h.key} className="flex items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <Link href={`/r/${h.owner}/${h.repo}`} className="font-medium hover:text-primary hover:underline">
                    {h.fullName}
                  </Link>
                  <p className="text-xs text-muted-foreground">
                    {[h.language, `${compact(h.stars)} stars`, `analyzed ${ago(h.analyzedAt)}`, h.scope === "private" ? "private" : null].filter(Boolean).join(" · ")}
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Remove ${h.fullName} from history`}
                  onClick={async () => {
                    await deleteHistory(h.key);
                    await load();
                  }}
                >
                  <Trash2 />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
