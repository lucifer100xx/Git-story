"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, FolderGit2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { parseRepoInput } from "@/lib/validation/repo";
import { cn } from "@/lib/utils";

export function RepoInput({ className, autoFocus = false, size = "lg" }: { className?: string; autoFocus?: boolean; size?: "lg" | "default" }) {
  const router = useRouter();
  const [value, setValue] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [pending, startTransition] = React.useTransition();
  const id = React.useId();

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseRepoInput(value);
    if (!parsed) {
      setError("Enter a GitHub repository like owner/name or https://github.com/owner/name.");
      return;
    }
    setError(null);
    startTransition(() => router.push(`/r/${encodeURIComponent(parsed.owner)}/${encodeURIComponent(parsed.repo)}`));
  };

  return (
    <form onSubmit={submit} className={cn("w-full", className)} noValidate>
      <label htmlFor={id} className="sr-only">
        GitHub repository URL
      </label>
      <div className={cn("flex items-center gap-2 rounded-2xl border border-input bg-card p-1.5 shadow-soft transition-shadow focus-within:shadow-lift focus-within:outline-2 focus-within:outline-ring", error && "border-destructive")}>
        <FolderGit2 className="ml-2.5 size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
        <input
          id={id}
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            if (error) setError(null);
          }}
          placeholder="github.com/owner/repository"
          autoComplete="off"
          spellCheck={false}
          autoFocus={autoFocus}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-err` : undefined}
          className={cn("min-w-0 flex-1 bg-transparent px-1 outline-none placeholder:text-muted-foreground/70", size === "lg" ? "h-11 text-base" : "h-9 text-sm")}
        />
        <Button type="submit" size={size === "lg" ? "lg" : "default"} className="rounded-xl" disabled={pending}>
          {pending ? <Loader2 className="animate-spin" /> : null}
          <span className="hidden sm:inline">Analyze repository</span>
          <span className="sm:hidden">Analyze</span>
          {!pending && <ArrowRight />}
        </Button>
      </div>
      {error && (
        <p id={`${id}-err`} role="alert" className="mt-2 text-sm text-destructive">
          {error}
        </p>
      )}
    </form>
  );
}
