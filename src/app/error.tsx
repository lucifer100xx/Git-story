"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-xl flex-col justify-center px-6 py-16" role="alert">
      <p className="text-sm font-semibold uppercase tracking-[0.18em] text-primary">Something broke</p>
      <h1 className="mt-2 font-serif text-4xl font-semibold tracking-tight">This page hit an unexpected error.</h1>
      <p className="mt-3 text-muted-foreground">Your saved data is untouched. Trying again usually works; if it doesn&apos;t, the repository may have data GitStory doesn&apos;t handle yet.</p>
      {error.digest && <p className="mt-2 font-mono text-xs text-muted-foreground">Reference: {error.digest}</p>}
      <div className="mt-6 flex gap-2">
        <Button onClick={reset}>Try again</Button>
        <Button variant="outline" asChild>
          <Link href="/">Go home</Link>
        </Button>
      </div>
    </div>
  );
}
