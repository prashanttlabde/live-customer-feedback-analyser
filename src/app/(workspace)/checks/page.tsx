import { connection } from "next/server";
import { eq } from "drizzle-orm";
import { PageHeader } from "@/components/PageHeader";
import { StateBlock } from "@/components/StateBlock";
import { getDb } from "@/db/client";
import { checks } from "@/db/schema";
import { getAppMode } from "@/lib/config";
import { getVisibleRun } from "@/lib/visible-run";
import { runJourneyChecks } from "@/journey/checks";
import { getVisibleJourneyRun } from "@/journey/load";

export default async function ChecksPage() {
  // Never touch the database while Next prerenders at build time.
  await connection();
  const db = getDb();
  const run = await getVisibleRun(db, getAppMode());
  const rows = run
    ? await db.select().from(checks).where(eq(checks.runId, run.id))
    : [];
  // Journey checks are separate and read-only; a missing module or table just yields an empty list.
  const journeyChecks = await (async () => {
    try {
      const jr = await getVisibleJourneyRun(db, getAppMode());
      return jr ? await runJourneyChecks(db, jr.id) : [];
    } catch {
      return [];
    }
  })();
  return (
    <>
      <PageHeader
        title="Checks"
        subtitle="Automated checks on the run. Blocking checks must all pass before a run can be published."
      />
      {rows.length === 0 ? (
        <StateBlock
          kind="empty"
          title="No checks recorded yet"
          body="Checks are recorded when the admin runs them."
        />
      ) : (
        <ul className="space-y-3">
          {rows.map((r) => {
            const d = r.details as { label?: string } & Record<string, unknown>;
            const { label, ...rest } = d;
            return (
              <li
                key={r.id}
                className="rounded-3xl border border-line bg-surface p-5 text-sm"
              >
                <p>
                  <strong
                    className={
                      r.status === "pass" ? "text-ok-text" : "text-danger-text"
                    }
                  >
                    {r.status.toUpperCase()}
                  </strong>{" "}
                  <span className="text-muted">
                    {r.blocking ? "(blocking)" : "(advisory)"}
                  </span>{" "}
                  {label ?? r.checkKey}
                </p>
                {Object.keys(rest).length > 0 ? (
                  <p className="mt-1 break-words text-xs text-muted">
                    {JSON.stringify(rest)}
                  </p>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
      {journeyChecks.length > 0 ? (
        <section className="mt-10" aria-labelledby="journey-checks">
          <h2 id="journey-checks" className="mb-1 text-lg font-medium">
            Journey checks
          </h2>
          <p className="mb-3 text-sm text-muted">
            Separate and non-blocking: they never gate the main run&apos;s
            approval.
          </p>
          <ul className="space-y-3">
            {journeyChecks.map((c) => (
              <li
                key={c.key}
                className="rounded-3xl border border-line bg-surface p-5 text-sm"
              >
                <strong
                  className={
                    c.status === "pass" ? "text-ok-text" : "text-danger-text"
                  }
                >
                  {c.status.toUpperCase()}
                </strong>{" "}
                <span className="text-muted">(advisory)</span> {c.label}
                <p className="mt-1 break-words text-xs text-muted">
                  {JSON.stringify(c.details)}
                </p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}
