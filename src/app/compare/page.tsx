import type { Metadata } from "next";
import { Suspense } from "react";
import { ComparePage } from "@/components/pages/compare";

export const metadata: Metadata = { title: "Compare repositories", description: "Compare two GitHub repositories over the same date range." };

export default function Page() {
  return (
    <Suspense>
      <ComparePage />
    </Suspense>
  );
}
