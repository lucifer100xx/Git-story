import { ContributorsView } from "@/components/views/contributors";
import { repoMetadata } from "@/lib/metadata";

type P = { params: Promise<{ owner: string; repo: string }> };
export const generateMetadata = ({ params }: P) => repoMetadata(params, "Contributors");
export default function Page() {
  return <ContributorsView />;
}
