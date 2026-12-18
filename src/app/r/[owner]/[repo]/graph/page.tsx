import { GraphView } from "@/components/views/graph";
import { repoMetadata } from "@/lib/metadata";

type P = { params: Promise<{ owner: string; repo: string }> };
export const generateMetadata = ({ params }: P) => repoMetadata(params, "Branch graph");
export default function Page() {
  return <GraphView />;
}
