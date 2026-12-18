import { OverviewView } from "@/components/views/overview";
import { repoMetadata } from "@/lib/metadata";

type P = { params: Promise<{ owner: string; repo: string }> };
export const generateMetadata = ({ params }: P) => repoMetadata(params, "");
export default function Page() {
  return <OverviewView />;
}
