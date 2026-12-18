import { PresentView } from "@/components/views/present";
import { repoMetadata } from "@/lib/metadata";

type P = { params: Promise<{ owner: string; repo: string }> };
export const generateMetadata = ({ params }: P) => repoMetadata(params, "Presentation");
export default function Page() {
  return <PresentView />;
}
