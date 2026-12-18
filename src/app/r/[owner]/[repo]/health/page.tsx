import { HealthView } from "@/components/views/health";
import { repoMetadata } from "@/lib/metadata";

type P = { params: Promise<{ owner: string; repo: string }> };
export const generateMetadata = ({ params }: P) => repoMetadata(params, "Health");
export default function Page() {
  return <HealthView />;
}
