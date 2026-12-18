import Link from "next/link";
import { BookOpenText, Clock3, Download, FileCode2, GitBranch, GitCompareArrows, HeartPulse, Lock, Presentation, Tag, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RepoInput } from "@/components/home/repo-input";
import { GitPreview } from "@/components/home/git-preview";
import { RecentRepos } from "@/components/home/recent-repos";

const FEATURES = [
  { icon: BookOpenText, title: "Project story", text: "Chapters built from commit dates, messages, releases and changed files. Inferred themes are labelled as inferred." },
  { icon: Clock3, title: "Commit timeline", text: "Every analyzed commit grouped by day, filterable by author, branch, path, date and kind of change." },
  { icon: GitBranch, title: "Branch graph", text: "A zoomable commit DAG drawn only from real parent links, with merges, tags and branch heads." },
  { icon: Users, title: "Contributors", text: "Activity calendars, first and latest contributions, and favourite files, with honest caveats about commit counts." },
  { icon: FileCode2, title: "Code evolution", text: "File heatmaps, the most-changed files, and per-file history with diffs and rename trails." },
  { icon: Tag, title: "Release journey", text: "Versions on a horizontal timeline with notes, gaps between releases and commits between tags." },
  { icon: GitCompareArrows, title: "Compare", text: "Two repositories side by side over the same date range, with every data limitation spelled out." },
  { icon: HeartPulse, title: "Health signals", text: "Transparent, rule-based checks for activity, docs, tests and CI. Each one explains what it can't tell you." },
  { icon: Presentation, title: "Present & export", text: "Turn the story into a fullscreen deck, or export PDF, CSV and JSON reports." },
];

export default function HomePage() {
  return (
    <div className="mx-auto w-full max-w-[1200px] px-4 sm:px-8">
      <section className="grid items-center gap-10 py-12 sm:py-16 lg:grid-cols-[1.1fr_0.9fr] lg:py-20">
        <div className="animate-fade-up">
          <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1 text-xs text-muted-foreground shadow-soft">
            <span className="size-1.5 rounded-full bg-secondary" /> Real repository data. No account needed for public repos.
          </p>
          <h1 className="font-serif text-5xl font-semibold leading-[1.05] tracking-tight text-balance sm:text-6xl">
            Every commit has a <em className="text-primary">story.</em>
          </h1>
          <p className="mt-5 max-w-xl text-lg text-muted-foreground text-pretty">
            GitStory reads a GitHub repository and tells you how it started, how it grew and where it stands, without scrolling through hundreds of commits.
          </p>
          <RepoInput className="mt-8 max-w-xl" />
          <div className="mt-4 flex flex-wrap items-center gap-3 text-sm">
            <Button asChild variant="outline">
              <Link href="/r/_demo/aurora-notes">Explore demo</Link>
            </Button>
            <span className="text-muted-foreground">
              or try{" "}
              <Link href="/r/sindresorhus/is-plain-obj" className="font-medium text-foreground underline-offset-2 hover:underline">
                sindresorhus/is-plain-obj
              </Link>
            </span>
          </div>
        </div>
        <div className="animate-fade-up [animation-delay:120ms]">
          <GitPreview />
        </div>
      </section>

      <section className="py-8" aria-labelledby="recent-heading">
        <h2 id="recent-heading" className="mb-4 font-serif text-2xl font-semibold tracking-tight">
          Recently analyzed
        </h2>
        <RecentRepos />
      </section>

      <section className="py-12" aria-labelledby="features-heading">
        <h2 id="features-heading" className="font-serif text-3xl font-semibold tracking-tight">
          Read a codebase like a book
        </h2>
        <p className="mt-2 max-w-2xl text-muted-foreground">Deterministic analysis, no paid AI. GitStory never invents events: when something is inferred, it says so.</p>
        <ul className="mt-8 grid gap-px overflow-hidden rounded-2xl border border-border bg-border sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => (
            <li key={f.title} className="bg-card p-6">
              <f.icon className="size-5 text-primary" />
              <h3 className="mt-3 font-serif text-lg font-semibold">{f.title}</h3>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{f.text}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="mb-16 grid gap-6 rounded-2xl border border-border bg-subtle p-6 sm:p-8 md:grid-cols-3">
        <div>
          <Lock className="size-5 text-secondary" />
          <h3 className="mt-2 font-serif text-lg font-semibold">Read-only, always</h3>
          <p className="mt-1 text-sm text-muted-foreground">GitStory only reads. It never pushes, edits or deletes anything in a repository.</p>
        </div>
        <div>
          <Download className="size-5 text-secondary" />
          <h3 className="mt-2 font-serif text-lg font-semibold">Your data stays local</h3>
          <p className="mt-1 text-sm text-muted-foreground">History, favorites and cached reports live in your browser&apos;s storage. Delete them any time in Settings.</p>
        </div>
        <div>
          <GitBranch className="size-5 text-secondary" />
          <h3 className="mt-2 font-serif text-lg font-semibold">Private repos, on your terms</h3>
          <p className="mt-1 text-sm text-muted-foreground">Optional GitHub sign-in uses read-only access to the repositories you choose. Tokens stay on the server.</p>
        </div>
      </section>
    </div>
  );
}
