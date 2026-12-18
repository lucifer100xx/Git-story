import { cn } from "@/lib/utils";

/** Original GitStory mark: a trunk line that branches into a story arc, ending in a page fold. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("size-7", className)} aria-hidden="true" fill="none">
      <rect x="1" y="1" width="30" height="30" rx="9" fill="var(--primary)" />
      <path d="M11 24V8" stroke="var(--primary-foreground)" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M11 18c0-4 3-5.5 6.5-5.5H21" stroke="var(--primary-foreground)" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="11" cy="24" r="2.4" fill="var(--primary-foreground)" />
      <circle cx="11" cy="8" r="2.4" fill="var(--primary-foreground)" />
      <circle cx="22.5" cy="12.5" r="2.6" fill="var(--primary)" stroke="var(--primary-foreground)" strokeWidth="2" />
    </svg>
  );
}

export function Logo({ collapsed = false }: { collapsed?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <LogoMark />
      {!collapsed && <span className="font-serif text-[1.35rem] font-semibold tracking-tight">GitStory</span>}
    </span>
  );
}
