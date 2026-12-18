import type { Metadata } from "next";
import { SavedPage } from "@/components/pages/saved";

export const metadata: Metadata = { title: "Saved repositories" };

export default function Page() {
  return <SavedPage />;
}
