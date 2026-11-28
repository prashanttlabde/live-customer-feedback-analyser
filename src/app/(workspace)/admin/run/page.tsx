import { PlaceholderPage } from "@/components/PlaceholderPage";
import { requireAdminMode } from "@/lib/admin-page";

export default async function Page() {
  await requireAdminMode();
  return (
    <PlaceholderPage
      title="Run pipeline"
      note="This admin screen is built in a later stage."
    />
  );
}
