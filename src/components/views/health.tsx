"use client";

import * as React from "react";
import { AlertTriangle, CheckCircle2, CircleDashed, CircleHelp, Info, MinusCircle } from "lucide-react";
import { useAnalysis } from "@/components/repo/repo-provider";
import { PageHeader } from "@/components/common";
import { healthChecks, type HealthStatus } from "@/lib/analysis/health";
import { cn } from "@/lib/utils";

export const STATUS_META: Record<HealthStatus, { label: string; icon: React.ComponentType<{ className?: string }>; className: string }> = {
  good: { label: "Looks healthy", icon: CheckCircle2, className: "text-success bg-success-soft" },
  fair: { label: "Some signal", icon: MinusCircle, className: "text-warning bg-warning-soft" },
  attention: { label: "Worth a look", icon: AlertTriangle, className: "text-destructive bg-destructive/10" },
  unknown: { label: "Unknown", icon: CircleHelp, className: "text-muted-foreground bg-muted" },
  info: { label: "For information", icon: CircleDashed, className: "text-secondary bg-secondary-soft" },
};

export function HealthView() {
  const a = useAnalysis();
  const checks = React.useMemo(() => healthChecks(a), [a]);
  return (
    <div>
      <PageHeader eyebrow="Project health" title="Health signals" description="Seven transparent, rule-based checks. Each one shows its rule, the evidence it found, and what it cannot tell you." />
      <div className="mb-6 flex gap-3 rounded-xl border border-border bg-subtle px-4 py-3 text-sm">
        <Info className="mt-0.5 size-4 shrink-0 text-secondary" />
        <p className="text-muted-foreground">
          These are <strong className="font-medium text-foreground">signals about activity and configuration</strong>, not a grade. They don&apos;t prove that the code is correct, secure or reliable, and a quiet, finished project can be perfectly healthy.
        </p>
      </div>
      <ul className="grid gap-4 lg:grid-cols-2">
        {checks.map((c) => {
          const meta = STATUS_META[c.status];
          return (
            <li key={c.id} className="flex flex-col rounded-2xl border border-border bg-card p-5 shadow-soft">
              <div className="flex items-start justify-between gap-3">
                <h2 className="font-serif text-xl font-semibold">{c.label}</h2>
                <span className={cn("inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium", meta.className)}>
                  <meta.icon className="size-3.5" /> {meta.label}
                </span>
              </div>
              <p className="mt-2 text-[15px] font-medium">{c.value}</p>
              <p className="mt-1 text-sm text-muted-foreground">{c.explanation}</p>
              <dl className="mt-4 space-y-2 border-t border-border pt-3 text-sm">
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Rule</dt>
                  <dd>{c.rule}</dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">What this can&apos;t tell you</dt>
                  <dd>{c.limitation}</dd>
                </div>
                {c.evidence.length > 0 && (
                  <div>
                    <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Evidence</dt>
                    <dd className="mt-1 flex flex-wrap gap-1.5">
                      {c.evidence.slice(0, 12).map((e) => (
                        <span key={e} className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-xs">
                          {e}
                        </span>
                      ))}
                    </dd>
                  </div>
                )}
              </dl>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
