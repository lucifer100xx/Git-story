"use client";

import * as React from "react";
import { Table2, BarChart3 } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/misc";

export interface TableSpec {
  columns: string[];
  rows: (string | number)[][];
}

/** Card wrapper for charts with an accessible table view toggle. */
export function ChartCard({ title, description, table, children, className, height = 260, footer }: { title: string; description?: React.ReactNode; table?: TableSpec; children: React.ReactNode; className?: string; height?: number; footer?: React.ReactNode }) {
  const [showTable, setShowTable] = React.useState(false);
  return (
    <Card className={className}>
      <CardHeader className="flex-row items-start justify-between gap-2">
        <div>
          <CardTitle className="text-base">{title}</CardTitle>
          {description && <CardDescription className="mt-0.5 text-xs">{description}</CardDescription>}
        </div>
        {table && (
          <Button variant="ghost" size="icon-sm" onClick={() => setShowTable((s) => !s)} aria-pressed={showTable} aria-label={showTable ? "Show chart" : "Show data as table"} title={showTable ? "Show chart" : "Show data as table"}>
            {showTable ? <BarChart3 /> : <Table2 />}
          </Button>
        )}
      </CardHeader>
      <CardContent>
        {showTable && table ? (
          <div className="max-h-[320px] overflow-auto rounded-lg border border-border">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-muted text-left text-xs text-muted-foreground">
                <tr>{table.columns.map((c) => <th key={c} className="px-3 py-2 font-medium">{c}</th>)}</tr>
              </thead>
              <tbody>
                {table.rows.map((r, i) => (
                  <tr key={i} className="border-t border-border">
                    {r.map((v, j) => <td key={j} className="px-3 py-1.5 tabular-nums">{v}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div style={{ height }}>{children}</div>
        )}
        {footer && <div className="mt-3 text-xs text-muted-foreground">{footer}</div>}
      </CardContent>
    </Card>
  );
}

export function ChartSkeleton({ height = 260 }: { height?: number }) {
  return <Skeleton style={{ height }} className="w-full rounded-lg" />;
}

export const SERIES = ["var(--series-1)", "var(--series-2)", "var(--series-3)", "var(--series-4)", "var(--series-5)", "var(--series-6)"];
export const OTHER = "var(--series-muted)";
