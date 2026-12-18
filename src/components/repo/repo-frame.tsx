"use client";

import { usePathname } from "next/navigation";
import { RepoGate, RepoHeader } from "./repo-chrome";

export function RepoFrame({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  if (pathname.endsWith("/present")) return <RepoGate>{children}</RepoGate>;
  return (
    <>
      <RepoHeader />
      <RepoGate>
        <div className="mx-auto w-full max-w-[1400px] px-4 py-6 animate-fade-in sm:px-8 sm:py-8">{children}</div>
      </RepoGate>
    </>
  );
}
