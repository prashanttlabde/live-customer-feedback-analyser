import { PageHeader } from "./PageHeader";
import { StateBlock } from "./StateBlock";

export function PlaceholderPage({
  title,
  subtitle,
  note,
}: {
  title: string;
  subtitle?: string;
  note?: string;
}) {
  return (
    <>
      <PageHeader title={title} subtitle={subtitle} />
      <StateBlock kind="empty" body={note} />
    </>
  );
}
