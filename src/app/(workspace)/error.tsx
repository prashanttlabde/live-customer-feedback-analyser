"use client";

import { StateBlock } from "@/components/StateBlock";

export default function WorkspaceError({
  reset,
}: {
  error: Error;
  reset: () => void;
}) {
  return (
    <div className="space-y-4">
      <StateBlock kind="error" />
      <button
        type="button"
        onClick={reset}
        className="rounded-full bg-accent-strong px-5 py-2 text-sm font-medium text-white"
      >
        Try again
      </button>
    </div>
  );
}
