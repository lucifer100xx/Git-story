"use client";

import * as React from "react";
import { useHydrated } from "@/lib/hooks";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTheme } from "next-themes";
import {
  BookOpenText,
  Clock3,
  FileCode2,
  GitBranch,
  GitCompareArrows,
  HeartPulse,
  Home,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  Monitor,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Presentation,
  Settings,
  Star,
  Sun,
  Tag,
  Users,
} from "lucide-react";
import { Logo } from "./logo";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Tooltip } from "@/components/ui/misc";
import { useSession } from "@/components/session";
import { cn } from "@/lib/utils";
import { DEMO_OWNER } from "@/lib/validation/repo";

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  exact?: boolean;
}

const GLOBAL_NAV: NavItem[] = [
  { href: "/", label: "Home", icon: Home, exact: true },
  { href: "/compare", label: "Compare", icon: GitCompareArrows },
  { href: "/saved", label: "Saved", icon: Star },
  { href: "/settings", label: "Settings", icon: Settings },
];

export const REPO_SECTIONS = [
  { slug: "", label: "Overview", icon: LayoutDashboard },
  { slug: "story", label: "Story", icon: BookOpenText },
  { slug: "timeline", label: "Timeline", icon: Clock3 },
  { slug: "graph", label: "Branch graph", icon: GitBranch },
  { slug: "contributors", label: "Contributors", icon: Users },
  { slug: "code", label: "Code evolution", icon: FileCode2 },
  { slug: "releases", label: "Releases", icon: Tag },
  { slug: "health", label: "Health", icon: HeartPulse },
  { slug: "present", label: "Present", icon: Presentation },
] as const;

function repoFromPath(pathname: string): { owner: string; repo: string } | null {
  const m = /^\/r\/([^/]+)\/([^/]+)/.exec(pathname);
  return m ? { owner: decodeURIComponent(m[1]), repo: decodeURIComponent(m[2]) } : null;
}

const COLLAPSE_KEY = "gitstory:sidebar-collapsed";

function NavLink({ item, active, collapsed, onNavigate }: { item: NavItem; active: boolean; collapsed: boolean; onNavigate?: () => void }) {
  const Icon = item.icon;
  const link = (
    <Link
      href={item.href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={cn(
        "group flex h-9 items-center gap-3 rounded-lg px-2.5 text-sm transition-colors",
        active ? "bg-card font-medium text-foreground shadow-soft" : "text-muted-foreground hover:bg-accent hover:text-foreground",
        collapsed && "justify-center px-0",
      )}
    >
      <Icon className={cn("size-[18px] shrink-0", active && "text-primary")} />
      {!collapsed && <span className="truncate">{item.label}</span>}
    </Link>
  );
  return collapsed ? <Tooltip content={item.label} side="right">{link}</Tooltip> : link;
}

function SidebarBody({ collapsed, onNavigate }: { collapsed: boolean; onNavigate?: () => void }) {
  const pathname = usePathname();
  const repo = repoFromPath(pathname);
  const isActive = (item: NavItem) => (item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`));

  return (
    <nav aria-label="Main" className="flex flex-1 flex-col gap-6 overflow-y-auto px-3 py-4">
      <div className="flex flex-col gap-0.5">
        {GLOBAL_NAV.map((item) => (
          <NavLink key={item.href} item={item} active={isActive(item)} collapsed={collapsed} onNavigate={onNavigate} />
        ))}
      </div>
      {repo && (
        <div className="flex flex-col gap-0.5">
          {!collapsed && (
            <p className="mb-1 truncate px-2.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground" title={`${repo.owner}/${repo.repo}`}>
              {repo.owner === DEMO_OWNER ? "Demo" : repo.owner} / {repo.repo}
            </p>
          )}
          {REPO_SECTIONS.map((s) => {
            const href = `/r/${encodeURIComponent(repo.owner)}/${encodeURIComponent(repo.repo)}${s.slug ? `/${s.slug}` : ""}`;
            const active = s.slug ? pathname.startsWith(href) : pathname === href;
            return <NavLink key={s.slug} item={{ href, label: s.label, icon: s.icon }} active={active} collapsed={collapsed} onNavigate={onNavigate} />;
          })}
        </div>
      )}
    </nav>
  );
}

function ThemeMenu() {
  const { theme, setTheme } = useTheme();
  const mounted = useHydrated();
  const Icon = !mounted ? Monitor : theme === "dark" ? Moon : theme === "light" ? Sun : Monitor;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label="Change theme">
          <Icon />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={() => setTheme("light")}>
          <Sun /> Light
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => setTheme("dark")}>
          <Moon /> Dark
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => setTheme("system")}>
          <Monitor /> System
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function AccountMenu() {
  const { session, signIn, signOut } = useSession();
  if (!session?.authEnabled) return null;
  if (!session.user) {
    return (
      <Button variant="outline" size="sm" onClick={() => signIn()}>
        <LogIn /> <span className="hidden sm:inline">Sign in</span>
      </Button>
    );
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button className="flex items-center gap-2 rounded-full p-0.5 pr-2 text-sm hover:bg-accent" aria-label="Account menu">
          {session.user.avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={session.user.avatarUrl} alt="" className="size-7 rounded-full" referrerPolicy="no-referrer" />
          ) : (
            <span className="grid size-7 place-items-center rounded-full bg-muted text-xs">{session.user.login[0]?.toUpperCase()}</span>
          )}
          <span className="hidden max-w-28 truncate sm:inline">{session.user.login}</span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuLabel>Signed in as {session.user.login}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/settings#account">
            <Settings /> Connection settings
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => void signOut()}>
          <LogOut /> Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

// The sidebar preference lives in localStorage; reading it through an external
// store keeps the server render (expanded) and the client in sync without effects.
const collapseListeners = new Set<() => void>();
function readCollapsed() {
  try {
    return window.localStorage.getItem(COLLAPSE_KEY) === "1";
  } catch {
    return false;
  }
}
function setCollapsedPref(v: boolean) {
  try {
    window.localStorage.setItem(COLLAPSE_KEY, v ? "1" : "0");
  } catch {
    /* storage blocked (e.g. strict privacy mode): the sidebar stays expanded */
  }
  for (const l of collapseListeners) l();
}
function useCollapsed() {
  return React.useSyncExternalStore(
    (cb) => {
      collapseListeners.add(cb);
      window.addEventListener("storage", cb);
      return () => {
        collapseListeners.delete(cb);
        window.removeEventListener("storage", cb);
      };
    },
    readCollapsed,
    () => false,
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const collapsed = useCollapsed();
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const pathname = usePathname();
  const presenting = /\/present$/.test(pathname);

  const toggle = () => setCollapsedPref(!collapsed);

  if (presenting) return <>{children}</>;

  return (
    <div className="flex min-h-dvh">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[60] focus:rounded-md focus:bg-card focus:px-3 focus:py-2 focus:shadow-lift">
        Skip to content
      </a>
      <aside
        className={cn(
          "no-print sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-border bg-sidebar transition-[width] duration-200 md:flex",
          collapsed ? "w-[68px]" : "w-60",
        )}
      >
        <div className={cn("flex h-14 items-center border-b border-border px-4", collapsed && "justify-center px-0")}>
          <Link href="/" aria-label="GitStory home" className="rounded-md">
            <Logo collapsed={collapsed} />
          </Link>
        </div>
        <SidebarBody collapsed={collapsed} />
        <div className={cn("border-t border-border p-3", collapsed && "flex justify-center")}>
          <Button variant="ghost" size={collapsed ? "icon-sm" : "sm"} onClick={toggle} aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} aria-expanded={!collapsed} className={cn(!collapsed && "w-full justify-start text-muted-foreground")}>
            {collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
            {!collapsed && "Collapse"}
          </Button>
        </div>
      </aside>

      <Dialog open={mobileOpen} onOpenChange={setMobileOpen}>
        <DialogContent side="left" className="flex flex-col bg-sidebar p-0" aria-describedby={undefined}>
          <DialogTitle className="sr-only">Navigation</DialogTitle>
          <div className="flex h-14 items-center border-b border-border px-4">
            <Logo />
          </div>
          <SidebarBody collapsed={false} onNavigate={() => setMobileOpen(false)} />
        </DialogContent>
      </Dialog>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-border bg-background/85 px-3 backdrop-blur-sm sm:px-5">
          <Button variant="ghost" size="icon-sm" className="md:hidden" onClick={() => setMobileOpen(true)} aria-label="Open navigation">
            <Menu />
          </Button>
          <Link href="/" className="md:hidden" aria-label="GitStory home">
            <Logo />
          </Link>
          <div className="flex-1" />
          <ThemeMenu />
          <AccountMenu />
        </header>
        <main id="main" className="flex-1">
          {children}
        </main>
      </div>
    </div>
  );
}
