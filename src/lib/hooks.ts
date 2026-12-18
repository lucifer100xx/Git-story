"use client";

import * as React from "react";

const MINUTE = 60_000;
const floorMinute = (t: number) => Math.floor(t / MINUTE) * MINUTE;

let clientNow = floorMinute(Date.now());
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | null = null;

function subscribe(cb: () => void) {
  listeners.add(cb);
  clientNow = floorMinute(Date.now());
  if (!timer) {
    timer = setInterval(() => {
      clientNow = floorMinute(Date.now());
      for (const l of listeners) l();
    }, MINUTE);
  }
  return () => {
    listeners.delete(cb);
    if (listeners.size === 0 && timer) {
      clearInterval(timer);
      timer = null;
    }
  };
}

/**
 * The current time, rounded to the minute and refreshed every minute.
 * Rendering with it (instead of calling Date.now() in render) keeps components
 * pure and lets server and client agree during hydration.
 */
export function useNow(): number {
  return React.useSyncExternalStore(
    subscribe,
    () => clientNow,
    () => floorMinute(Date.now()),
  );
}

const noop = () => () => undefined;

/** False during server render and hydration, true afterwards. */
export function useHydrated(): boolean {
  return React.useSyncExternalStore(
    noop,
    () => true,
    () => false,
  );
}
