"use client";

import * as React from "react";
import Link from "next/link";
import { Lock, Pin, PinOff, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { deleteAnalysis, listAnalyses, setPinned, type StoredAnalysis } from "@/lib/storage/db";
import { ago, bytes } from "@/lib/format";

export type SavedAnalysis = Omit<StoredAnalysis, "analysis">;

/** Lists analyses stored in IndexedDB, available offline, with pin and delete. */
export function useSavedAnalyses() {
  const [items, setItems] = React.useState<SavedAnalysis[] | null>(null);
  const reload = React.useCallback(async () => setItems(await listAnalyses().catch(() => [])), []);
  React.useEffect(() => {
    let alive = true;
    listAnalyses()
      .catch(() => [])
      .then((list) => alive && setItems(list));
    return () => {
      alive = false;
    };
  }, []);
  return { items, reload };
}

export function SavedAnalysesList({ items, reload, empty }: { items: SavedAnalysis[] | null; reload: () => Promise<void>; empty: React.ReactNode }) {
  if (items === null) return <p className="text-sm text-muted-foreground">Loading…</p>;
  if (items.length === 0) return <>{empty}</>;
  return (
    <ul className="divide-y divide-border rounded-xl border border-border bg-card">
      {items.map((it) => (
        <li key={it.id} className="flex items-center gap-3 px-4 py-3">
          <div className="min-w-0 flex-1">
            <Link href={`/r/${it.key}`} className="font-medium hover:text-primary hover:underline">
              {it.key}
            </Link>
            <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
              {it.scope === "private" && (
                <span className="inline-flex items-center gap-1 text-warning">
                  <Lock className="size-3" /> private
                </span>
              )}
              <span>saved {ago(it.savedAt)}</span>
              <span>{bytes(it.sizeBytes)}</span>
              {it.pinned && <span className="text-primary">pinned</span>}
            </p>
          </div>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={it.pinned ? `Unpin ${it.key}` : `Pin ${it.key} so it is never evicted`}
            title={it.pinned ? "Unpin" : "Pin: keep this report offline even when the cache is full"}
            onClick={async () => {
              await setPinned(it.id, !it.pinned);
              await reload();
            }}
          >
            {it.pinned ? <PinOff /> : <Pin />}
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Delete cached report for ${it.key}`}
            onClick={async () => {
              await deleteAnalysis(it.id);
              await reload();
            }}
          >
            <Trash2 />
          </Button>
        </li>
      ))}
    </ul>
  );
}
