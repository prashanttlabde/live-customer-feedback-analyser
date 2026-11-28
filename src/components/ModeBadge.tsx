import type { AppMode } from "@/lib/config";

export function ModeBadge({ mode }: { mode: AppMode }) {
  const label = mode === "admin" ? "Admin mode" : "Viewer mode";
  return (
    <span className="inline-flex items-center rounded-full border border-line bg-surface-2 px-3 py-1 text-xs font-medium text-accent-text">
      {label}
    </span>
  );
}
