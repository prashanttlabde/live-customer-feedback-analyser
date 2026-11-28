import { StateBlock } from "@/components/StateBlock";

export default function NotFound() {
  return (
    <StateBlock
      kind="empty"
      title="Page not found"
      body="This page does not exist in the current mode."
    />
  );
}
