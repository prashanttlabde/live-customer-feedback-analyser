import { eq } from "drizzle-orm";
import { ApproveClient } from "@/components/ApproveClient";
import { PageHeader } from "@/components/PageHeader";
import { checks } from "@/db/schema";
import { getDb } from "@/db/client";
import { requireAdminMode } from "@/lib/admin-page";
import { getVisibleRun } from "@/lib/visible-run";

export default async function ApprovePage() {
  await requireAdminMode();
  const db = getDb();
  const run = await getVisibleRun(db, "admin");
  const rows = run
    ? await db.select().from(checks).where(eq(checks.runId, run.id))
    : [];
  return (
    <>
      <PageHeader
        title="Approve and Publish"
        subtitle="Viewers see only the latest approved run. All blocking checks must pass."
      />
      <ApproveClient
        rows={rows.map((r) => ({
          key: r.checkKey,
          label: String((r.details as { label?: string }).label ?? r.checkKey),
          blocking: r.blocking,
          status: r.status,
          details: r.details,
        }))}
        runStatus={run ? run.status : "none"}
        tokenRequired={Boolean(process.env.ADMIN_TOKEN)}
      />
    </>
  );
}
