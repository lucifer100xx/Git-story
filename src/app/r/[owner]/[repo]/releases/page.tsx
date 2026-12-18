import { ReleasesView } from "@/components/views/releases";
import { repoMetadata } from "@/lib/metadata";

type P = { params: Promise<{ owner: string; repo: string }> };
export const generateMetadata = ({ params }: P) => repoMetadata(params, "Releases");
export default function Page() {
  return <ReleasesView />;
}
