import { TimelineView } from "@/components/views/timeline";
import { repoMetadata } from "@/lib/metadata";

type P = { params: Promise<{ owner: string; repo: string }> };
export const generateMetadata = ({ params }: P) => repoMetadata(params, "Timeline");
export default function Page() {
  return <TimelineView />;
}
