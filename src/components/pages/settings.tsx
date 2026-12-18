"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { useTheme } from "next-themes";
import { AlertTriangle, Check, Database, KeyRound, LogOut, Monitor, Moon, Palette, ShieldCheck, SlidersHorizontal, Sun, Trash2, Unplug } from "lucide-react";
import { Avatar, PageHeader } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";
import { Switch } from "@/components/ui/misc";
import { useSession } from "@/components/session";
import { clearCache, deleteAllLocalData, deletePrivateData, storageEstimate } from "@/lib/storage/db";
import { DEFAULT_SETTINGS, resetSettings, updateSettings, useSettings, type Settings } from "@/lib/storage/settings";
import { bytes } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useHydrated } from "@/lib/hooks";
import { SavedAnalysesList, useSavedAnalyses } from "./local-data";

const AUTH_MESSAGES: Record<string, { ok: boolean; text: string }> = {
  connected: { ok: true, text: "GitHub is connected. Private repositories you granted access to can now be analyzed." },
  "not-configured": { ok: false, text: "Sign-in isn't configured on this server. Public repositories still work without it." },
  denied: { ok: false, text: "GitHub sign-in was cancelled. Nothing was connected." },
  "invalid-state": { ok: false, text: "The sign-in request expired or didn't match. Please try again." },
  "invalid-code": { ok: false, text: "GitHub returned an unexpected response. Please try again." },
  "exchange-failed": { ok: false, text: "GitHub didn't accept the sign-in code. Please try again." },
  "user-failed": { ok: false, text: "Signed in, but GitHub didn't return your profile. Please try again." },
};

function Section({ icon: Icon, title, description, children }: { icon: React.ComponentType<{ className?: string }>; title: string; description?: React.ReactNode; children: React.ReactNode }) {
  const id = React.useId();
  return (
    <section aria-labelledby={id} className="grid gap-4 border-t border-border py-8 first:border-0 first:pt-0 lg:grid-cols-[280px_1fr]">
      <div>
        <h2 id={id} className="flex items-center gap-2 font-serif text-xl font-semibold">
          <Icon className="size-4 text-primary" /> {title}
        </h2>
        {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      </div>
      <div className="min-w-0 space-y-4">{children}</div>
    </section>
  );
}

function NumberSetting({ id, label, hint, field, min, max, step = 1 }: { id: string; label: string; hint: string; field: keyof Pick<Settings, "maxCommits" | "fileDetailCount" | "branchLimit" | "cacheTtlHours">; min: number; max: number; step?: number }) {
  const settings = useSettings();
  // null while not editing, so the field always shows the stored value otherwise.
  const [draft, setDraft] = React.useState<string | null>(null);
  const commit = () => {
    if (draft === null) return;
    const n = Number(draft);
    setDraft(null);
    if (draft.trim() === "" || !Number.isFinite(n)) return;
    const v = Math.min(max, Math.max(min, field === "cacheTtlHours" ? n : Math.round(n)));
    updateSettings({ [field]: v } as Partial<Settings>);
  };
  return (
    <div className="grid gap-1.5 sm:grid-cols-[1fr_140px] sm:items-center">
      <div>
        <Label htmlFor={id}>{label}</Label>
        <p className="text-xs text-muted-foreground">{hint}</p>
      </div>
      <Input id={id} type="number" inputMode="numeric" min={min} max={max} step={step} value={draft ?? String(settings[field])} onChange={(e) => setDraft(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === "Enter" && commit()} />
    </div>
  );
}

function ConfirmButton({ label, confirmLabel, onConfirm, icon: Icon }: { label: string; confirmLabel: string; onConfirm: () => Promise<void>; icon: React.ComponentType<{ className?: string }> }) {
  const [armed, setArmed] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  React.useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 5000);
    return () => clearTimeout(t);
  }, [armed]);
  return (
    <Button
      variant={armed ? "destructive" : "outline"}
      disabled={busy}
      onClick={async () => {
        if (!armed) return setArmed(true);
        setBusy(true);
        try {
          await onConfirm();
        } finally {
          setBusy(false);
          setArmed(false);
        }
      }}
    >
      <Icon /> {armed ? confirmLabel : label}
    </Button>
  );
}

export function SettingsPage() {
  const params = useSearchParams();
  const authMsg = AUTH_MESSAGES[params.get("auth") ?? ""];
  const { theme, setTheme } = useTheme();
  const mounted = useHydrated();
  const settings = useSettings();
  const { session, loading, signIn, signOut, disconnect } = useSession();
  const saved = useSavedAnalyses();
  const [estimate, setEstimate] = React.useState<{ usage: number | null; quota: number | null } | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);

  const refreshStorage = React.useCallback(async () => {
    await saved.reload();
    setEstimate(await storageEstimate().catch(() => ({ usage: null, quota: null })));
  }, [saved]);
  React.useEffect(() => {
    storageEstimate()
      .then(setEstimate)
      .catch(() => undefined);
  }, []);

  const cachedBytes = saved.items?.reduce((s, i) => s + i.sizeBytes, 0) ?? 0;

  return (
    <div className="mx-auto w-full max-w-[1100px] px-4 py-8 sm:px-8">
      <PageHeader eyebrow="Settings" title="Settings" description="Everything here is stored in this browser. GitStory has no accounts database." />

      {authMsg && (
        <div role="status" className={cn("mb-6 flex items-start gap-2 rounded-xl border p-4 text-sm", authMsg.ok ? "border-success/30 bg-success-soft" : "border-warning/30 bg-warning-soft")}>
          {authMsg.ok ? <Check className="mt-0.5 size-4 text-success" /> : <AlertTriangle className="mt-0.5 size-4 text-warning" />}
          {authMsg.text}
        </div>
      )}
      {notice && (
        <div role="status" className="mb-6 flex items-start gap-2 rounded-xl border border-border bg-subtle p-4 text-sm">
          <Check className="mt-0.5 size-4 text-success" /> {notice}
        </div>
      )}

      <Card>
        <CardContent className="p-6 sm:p-8">
          <Section icon={KeyRound} title="GitHub connection" description="Optional. Only needed for private repositories or a higher personal rate limit.">
            {loading ? (
              <p className="text-sm text-muted-foreground">Checking…</p>
            ) : session?.user ? (
              <>
                <div className="flex items-center gap-3">
                  <Avatar src={session.user.avatarUrl} name={session.user.login} size={40} />
                  <div>
                    <p className="font-medium">{session.user.name ?? session.user.login}</p>
                    <p className="text-sm text-muted-foreground">Connected as @{session.user.login}</p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="outline"
                    onClick={async () => {
                      await signOut();
                      setNotice("Signed out. Private reports cached in this browser were deleted.");
                    }}
                  >
                    <LogOut /> Sign out
                  </Button>
                  <ConfirmButton
                    icon={Unplug}
                    label="Disconnect and revoke"
                    confirmLabel="Click again to revoke access"
                    onConfirm={async () => {
                      const revoked = await disconnect();
                      setNotice(revoked ? "Access revoked on GitHub and signed out. Private data cached here was deleted." : "Signed out and private data deleted here, but GitHub didn't confirm the revocation. You can remove the app under GitHub → Settings → Applications.");
                    }}
                  />
                </div>
                <p className="text-xs text-muted-foreground">Sign out ends this session. Disconnect also revokes GitStory&apos;s authorization on GitHub, so the next sign-in asks again.</p>
              </>
            ) : session?.authEnabled ? (
              <>
                <Button onClick={() => signIn("/settings?auth=connected")}>
                  <KeyRound /> Connect GitHub
                </Button>
                <p className="text-xs text-muted-foreground">You choose which repositories to grant on GitHub. You can change or revoke that at any time.</p>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">Sign-in isn&apos;t configured on this server. Public repositories work without it.{session?.serverToken ? " Requests use the server's GitHub token for a higher rate limit." : " Without a server token, GitHub allows about 60 requests an hour per server."}</p>
            )}
            <ul className="space-y-1.5 rounded-xl bg-subtle p-4 text-sm">
              {[
                "Read-only access: repository contents and metadata. GitStory can't push, edit or delete anything.",
                "Your token stays in an encrypted, HTTP-only cookie. It never reaches this page's JavaScript, local storage or logs.",
                "Private data is never put in a shared server cache, and is only saved in this browser if you allow it below.",
              ].map((t) => (
                <li key={t} className="flex gap-2">
                  <ShieldCheck className="mt-0.5 size-4 shrink-0 text-secondary" /> {t}
                </li>
              ))}
            </ul>
          </Section>

          <Section icon={Palette} title="Appearance">
            <div role="radiogroup" aria-label="Theme" className="flex flex-wrap gap-2">
              {[
                { v: "light", label: "Light", icon: Sun },
                { v: "dark", label: "Dark", icon: Moon },
                { v: "system", label: "System", icon: Monitor },
              ].map((o) => (
                <Button key={o.v} role="radio" aria-checked={mounted && theme === o.v} variant={mounted && theme === o.v ? "secondary" : "outline"} onClick={() => setTheme(o.v)}>
                  <o.icon /> {o.label}
                </Button>
              ))}
            </div>
            <div className="flex items-center justify-between gap-4">
              <div>
                <Label htmlFor="reduce-motion">Reduce motion</Label>
                <p className="text-xs text-muted-foreground">Turns off page and chart animations. Your system setting is respected either way.</p>
              </div>
              <Switch id="reduce-motion" checked={settings.reduceMotion} onCheckedChange={(v) => updateSettings({ reduceMotion: v })} />
            </div>
          </Section>

          <Section icon={SlidersHorizontal} title="Analysis limits" description="Bigger numbers mean fuller history, more API requests and slower analysis.">
            <NumberSetting id="max-commits" label="Commits to fetch" hint="From the default branch, newest first (100–10,000)." field="maxCommits" min={100} max={10_000} step={100} />
            <NumberSetting id="file-details" label="Commits with file details" hint="Recent commits whose changed files are fetched one by one (0–500)." field="fileDetailCount" min={0} max={500} />
            <NumberSetting id="branch-limit" label="Extra branches" hint="Other branches whose unique commits are loaded for the graph (0–30)." field="branchLimit" min={0} max={30} />
            <NumberSetting id="ttl" label="Refresh cached reports after (hours)" hint="Older cached reports are re-analyzed when you open them online. 0 means always." field="cacheTtlHours" min={0} max={720} />
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                resetSettings();
                setNotice(`Limits reset to defaults (${DEFAULT_SETTINGS.maxCommits} commits, ${DEFAULT_SETTINGS.fileDetailCount} file details, ${DEFAULT_SETTINGS.branchLimit} branches).`);
              }}
            >
              Reset to defaults
            </Button>
          </Section>

          <Section icon={Database} title="Local data" description="Reports, favorites and history saved in this browser's IndexedDB.">
            <div className="flex items-center justify-between gap-4">
              <div>
                <Label htmlFor="cache-private">Keep private reports offline</Label>
                <p className="text-xs text-muted-foreground">Off by default. When on, private repository reports are saved in this browser. Turning it off deletes them.</p>
              </div>
              <Switch
                id="cache-private"
                checked={settings.cachePrivate}
                onCheckedChange={async (v) => {
                  updateSettings({ cachePrivate: v });
                  if (!v) {
                    await deletePrivateData().catch(() => undefined);
                    await refreshStorage();
                  }
                }}
              />
            </div>
            <p className="text-sm text-muted-foreground">
              {saved.items ? `${saved.items.length} cached report${saved.items.length === 1 ? "" : "s"}, about ${bytes(cachedBytes)}.` : "Counting…"}
              {estimate?.usage != null && ` This site uses ${bytes(estimate.usage)} of browser storage${estimate.quota ? ` (quota ${bytes(estimate.quota)})` : ""}.`}
            </p>
            <SavedAnalysesList items={saved.items} reload={refreshStorage} empty={<p className="text-sm text-muted-foreground">No cached reports.</p>} />
            <div className="flex flex-wrap gap-2">
              <ConfirmButton
                icon={Trash2}
                label="Clear cached reports"
                confirmLabel="Click again to clear"
                onConfirm={async () => {
                  await clearCache();
                  await refreshStorage();
                  setNotice("Cached reports deleted. Favorites and history were kept.");
                }}
              />
              <ConfirmButton
                icon={AlertTriangle}
                label="Delete all local data"
                confirmLabel="Click again to delete everything"
                onConfirm={async () => {
                  await deleteAllLocalData();
                  await refreshStorage();
                  setNotice("Everything GitStory stored in this browser was deleted, including settings, favorites and history.");
                }}
              />
            </div>
          </Section>
        </CardContent>
      </Card>
    </div>
  );
}
