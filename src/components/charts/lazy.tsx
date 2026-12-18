"use client";

import dynamic from "next/dynamic";
import { ChartSkeleton } from "./chart-card";

// Recharts is only loaded on pages that render a chart.
const loading = () => <ChartSkeleton height={240} />;
export const MonthlyBars = dynamic(() => import("./charts").then((m) => m.MonthlyBars), { ssr: false, loading });
export const StackedMonthly = dynamic(() => import("./charts").then((m) => m.StackedMonthly), { ssr: false, loading });
export const LinesMonthly = dynamic(() => import("./charts").then((m) => m.LinesMonthly), { ssr: false, loading });
export const AreaMonthly = dynamic(() => import("./charts").then((m) => m.AreaMonthly), { ssr: false, loading });
export const HorizontalBars = dynamic(() => import("./charts").then((m) => m.HorizontalBars), { ssr: false, loading });
export const FileTreemap = dynamic(() => import("./charts").then((m) => m.FileTreemap), { ssr: false, loading });
