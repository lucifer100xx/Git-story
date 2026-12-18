"use client";

import * as React from "react";
import { deletePrivateData } from "@/lib/storage/db";

export interface SessionInfo {
  authEnabled: boolean;
  serverToken: boolean;
  user: { id: number; login: string; name: string | null; avatarUrl: string | null } | null;
}

interface Ctx {
  session: SessionInfo | null;
  loading: boolean;
  refresh: () => Promise<void>;
  signIn: (returnTo?: string) => void;
  signOut: () => Promise<void>;
  disconnect: () => Promise<boolean>;
}

const SessionContext = React.createContext<Ctx | null>(null);

const ANONYMOUS: SessionInfo = { authEnabled: false, serverToken: false, user: null };

/** Returns null when the session endpoint can't be reached (e.g. offline). */
async function fetchSession(): Promise<SessionInfo | null> {
  try {
    const res = await fetch("/api/auth/session", { credentials: "same-origin", cache: "no-store" });
    return res.ok ? ((await res.json()) as SessionInfo) : ANONYMOUS;
  } catch {
    return null;
  }
}

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = React.useState<SessionInfo | null>(null);
  const [loading, setLoading] = React.useState(true);

  const refresh = React.useCallback(async () => {
    const next = await fetchSession();
    setSession((s) => next ?? s ?? ANONYMOUS);
    setLoading(false);
  }, []);

  React.useEffect(() => {
    let alive = true;
    fetchSession().then((next) => {
      if (!alive) return;
      setSession(next ?? ANONYMOUS);
      setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, []);

  const signIn = React.useCallback((returnTo?: string) => {
    const target = returnTo ?? window.location.pathname + window.location.search;
    // A full navigation is required: the login route answers with a redirect to GitHub.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign(`/api/auth/login?returnTo=${encodeURIComponent(target)}`);
  }, []);

  const signOut = React.useCallback(async () => {
    await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin" });
    await deletePrivateData().catch(() => undefined);
    await refresh();
  }, [refresh]);

  const disconnect = React.useCallback(async () => {
    const res = await fetch("/api/auth/disconnect", { method: "POST", credentials: "same-origin" });
    const json = (await res.json().catch(() => ({}))) as { revoked?: boolean };
    await deletePrivateData().catch(() => undefined);
    await refresh();
    return Boolean(json.revoked);
  }, [refresh]);

  const value = React.useMemo(() => ({ session, loading, refresh, signIn, signOut, disconnect }), [session, loading, refresh, signIn, signOut, disconnect]);
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): Ctx {
  const ctx = React.useContext(SessionContext);
  if (!ctx) throw new Error("useSession must be used inside SessionProvider");
  return ctx;
}
