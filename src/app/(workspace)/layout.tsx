import { Suspense } from "react";
import { Sidebar } from "@/components/Sidebar";
import { getRequestMode } from "@/lib/config";
import { getRunSummary } from "@/lib/site-data";

async function ModeSidebar() {
  const mode = await getRequestMode();
  const summary = await getRunSummary();
  return (
    <Sidebar
      mode={mode}
      health={{
        healthy: summary.healthy,
        runId: summary.run?.id ?? null,
        items: summary.analysed,
      }}
    />
  );
}

export default function WorkspaceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="relative isolate flex min-h-full flex-col lg:flex-row">
      <div aria-hidden="true" className="glow-app" />
      <Suspense fallback={<div className="lg:w-64" aria-hidden="true" />}>
        <ModeSidebar />
      </Suspense>
      <main className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
    </div>
  );
}
