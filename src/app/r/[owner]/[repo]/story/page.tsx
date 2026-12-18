import { StoryView } from "@/components/views/story";
import { repoMetadata } from "@/lib/metadata";

type P = { params: Promise<{ owner: string; repo: string }> };
export const generateMetadata = ({ params }: P) => repoMetadata(params, "Story");
export default function Page() {
  return <StoryView />;
}
