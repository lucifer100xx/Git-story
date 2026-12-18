import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-xl flex-col justify-center px-6 py-16">
      <p className="text-sm font-semibold uppercase tracking-[0.18em] text-primary">404</p>
      <h1 className="mt-2 font-serif text-4xl font-semibold tracking-tight">This page has no history.</h1>
      <p className="mt-3 text-muted-foreground">The address doesn&apos;t match a GitStory page, or the repository name isn&apos;t valid. Repository pages look like /r/owner/name.</p>
      <div className="mt-6 flex gap-2">
        <Button asChild>
          <Link href="/">Analyze a repository</Link>
        </Button>
        <Button variant="outline" asChild>
          <Link href="/r/_demo/aurora-notes">Explore the demo</Link>
        </Button>
      </div>
    </div>
  );
}
