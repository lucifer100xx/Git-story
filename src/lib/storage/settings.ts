"use client";

import { useSyncExternalStore } from "react";
import { z } from "zod";

/** Non-sensitive preferences. Stored in localStorage; never contains credentials. */
export const settingsSchema = z.object({
  maxCommits: z.number().int().min(100).max(10_000).default(1000),
  fileDetailCount: z.number().int().min(0).max(500).default(40),
  branchLimit: z.number().int().min(0).max(30).default(6),
  cacheTtlHours: z.number().min(0).max(24 * 30).default(12),
  cachePrivate: z.boolean().default(false),
  reduceMotion: z.boolean().default(false),
});

export type Settings = z.infer<typeof settingsSchema>;

const KEY = "gitstory:settings";
export const DEFAULT_SETTINGS: Settings = settingsSchema.parse({});

let current: Settings | null = null;
const listeners = new Set<() => void>();

function load(): Settings {
  if (typeof window === "undefined") return DEFAULT_SETTINGS;
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = settingsSchema.safeParse({ ...DEFAULT_SETTINGS, ...JSON.parse(raw) });
    return parsed.success ? parsed.data : DEFAULT_SETTINGS;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function getSettings(): Settings {
  if (!current) current = load();
  return current;
}

export function updateSettings(patch: Partial<Settings>): Settings {
  const next = settingsSchema.parse({ ...getSettings(), ...patch });
  current = next;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* storage full or disabled */
  }
  listeners.forEach((l) => l());
  return next;
}

export function resetSettings() {
  current = DEFAULT_SETTINGS;
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
  listeners.forEach((l) => l());
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function useSettings(): Settings {
  return useSyncExternalStore(subscribe, getSettings, () => DEFAULT_SETTINGS);
}
