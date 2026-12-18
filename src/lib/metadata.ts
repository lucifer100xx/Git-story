import type { Metadata } from "next";
import { isDemo } from "@/lib/validation/repo";

export async function repoMetadata(params: Promise<{ owner: string; repo: string }>, section: string): Promise<Metadata> {
  const p = await params;
  let owner = p.owner;
  let repo = p.repo;
  try {
    owner = decodeURIComponent(owner);
    repo = decodeURIComponent(repo);
  } catch {
    /* keep raw */
  }
  const name = isDemo(owner, repo) ? "Demo: aurora-notes" : `${owner}/${repo}`;
  return { title: section ? `${section} · ${name}` : name, robots: { index: false } };
}
