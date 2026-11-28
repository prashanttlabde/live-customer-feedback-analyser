import { Suspense } from "react";
import { Sidebar } from "@/components/Sidebar";
import { getRequestMode } from "@/lib/config";

async function ModeSidebar() {
  return <Sidebar mode={await getRequestMode()} />;
}

export default function WorkspaceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-full flex-col lg:flex-row">
      <Suspense fallback={<div className="lg:w-64" aria-hidden="true" />}>
        <ModeSidebar />
      </Suspense>
      <main className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
    </div>
  );
}
