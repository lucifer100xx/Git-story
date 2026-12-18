"use client";

import * as React from "react";
import { Info, Sparkles } from "lucide-react";
import { Tooltip } from "@/components/ui/misc";
import { cn } from "@/lib/utils";
import { initials } from "@/lib/format";

export function Avatar({ src, name, size = 28, className }: { src?: string | null; name: string; size?: number; className?: string }) {
  const [failed, setFailed] = React.useState(false);
  const style = { width: size, height: size };
  if (src && !failed && /^https:\/\/avatars\.githubusercontent\.com\//.test(src)) {
    const url = new URL(src);
    url.searchParams.set("s", String(size * 2));
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={url.toString()} alt="" style={style} loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(true)} className={cn("shrink-0 rounded-full bg-muted object-cover", className)} />
    );
  }
  return (
    <span aria-hidden="true" style={{ ...style, fontSize: Math.max(9, size * 0.38) }} className={cn("grid shrink-0 place-items-center rounded-full bg-secondary-soft font-medium text-secondary", className)}>
      {initials(name)}
    </span>
  );
}

export function PageHeader({ title, description, actions, eyebrow }: { title: React.ReactNode; description?: React.ReactNode; actions?: React.ReactNode; eyebrow?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {eyebrow && <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-primary">{eyebrow}</p>}
        <h1 className="font-serif text-3xl font-semibold tracking-tight text-balance sm:text-[2.1rem]">{title}</h1>
        {description && <p className="mt-1.5 max-w-2xl text-[15px] text-muted-foreground text-pretty">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Stat({ label, value, hint, icon: Icon, className }: { label: string; value: React.ReactNode; hint?: React.ReactNode; icon?: React.ComponentType<{ className?: string }>; className?: string }) {
  return (
    <div className={cn("rounded-xl border border-border bg-card p-4 shadow-soft", className)}>
      <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
        {Icon && <Icon className="size-3.5" />}
        {label}
      </div>
      <div className="mt-1.5 font-serif text-2xl font-semibold tabular-nums tracking-tight">{value}</div>
      {hint && <div className="mt-0.5 text-xs text-muted-foreground">{hint}</div>}
    </div>
  );
}

export function EmptyState({ icon: Icon = Info, title, children, className }: { icon?: React.ComponentType<{ className?: string }>; title: string; children?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col items-center justify-center rounded-xl border border-dashed border-border px-6 py-12 text-center", className)}>
      <Icon className="mb-3 size-6 text-muted-foreground" />
      <p className="font-serif text-lg font-semibold">{title}</p>
      {children && <div className="mt-1 max-w-md text-sm text-muted-foreground">{children}</div>}
    </div>
  );
}

/** Marks a statement derived by interpreting commit messages rather than read directly from data. */
export function InferredBadge({ label = "Inferred", why = "Derived by classifying commit messages and file paths with fixed rules. It can be wrong." }: { label?: string; why?: string }) {
  return (
    <Tooltip content={why}>
      <span tabIndex={0} className="inline-flex cursor-help items-center gap-1 rounded-full border border-dashed border-warning/60 px-1.5 py-px text-[10px] font-medium uppercase tracking-wide text-warning">
        <Sparkles className="size-2.5" />
        {label}
      </span>
    </Tooltip>
  );
}

export function SectionTitle({ children, aside, className }: { children: React.ReactNode; aside?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("mb-3 flex items-baseline justify-between gap-3", className)}>
      <h2 className="font-serif text-xl font-semibold tracking-tight">{children}</h2>
      {aside && <div className="text-sm text-muted-foreground">{aside}</div>}
    </div>
  );
}

export function ExternalLink({ href, children, className }: { href: string; children: React.ReactNode; className?: string }) {
  if (!href || !/^https:\/\/github\.com\//.test(href)) return <span className={className}>{children}</span>;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={cn("underline-offset-2 hover:underline", className)}>
      {children}
    </a>
  );
}
