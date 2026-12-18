import { notFound } from "next/navigation";
import { RepoProvider } from "@/components/repo/repo-provider";
import { RepoFrame } from "@/components/repo/repo-frame";
import { OWNER_RE, REPO_RE, isDemo } from "@/lib/validation/repo";

function decode(v: string): string | null {
  try {
    return decodeURIComponent(v);
  } catch {
    return null;
  }
}

export default async function RepoLayout({ children, params }: { children: React.ReactNode; params: Promise<{ owner: string; repo: string }> }) {
  const p = await params;
  const owner = decode(p.owner);
  const repo = decode(p.repo);
  if (!owner || !repo) notFound();
  if (!isDemo(owner, repo) && !(OWNER_RE.test(owner) && REPO_RE.test(repo) && repo !== "." && repo !== "..")) notFound();
  return (
    <RepoProvider key={`${owner}/${repo}`} owner={owner} repo={repo}>
      <RepoFrame>{children}</RepoFrame>
    </RepoProvider>
  );
}
