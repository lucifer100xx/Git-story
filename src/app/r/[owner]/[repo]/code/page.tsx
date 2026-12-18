import { CodeView } from "@/components/views/code";
import { repoMetadata } from "@/lib/metadata";

type P = { params: Promise<{ owner: string; repo: string }> };
export const generateMetadata = ({ params }: P) => repoMetadata(params, "Code evolution");
export default function Page() {
  return <CodeView />;
}
