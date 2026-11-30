import { connection } from "next/server";
import { PageHeader } from "@/components/PageHeader";
import { StateBlock } from "@/components/StateBlock";
import { getDb } from "@/db/client";
import { buildEvidenceInput } from "@/evidence/service";
import { getAppMode } from "@/lib/config";
import { getVisibleRun } from "@/lib/visible-run";

const pct = (v: number | null) =>
  v === null ? "not yet computed" : `${(v * 100).toFixed(0)}%`;

export default async function EvidencePage() {
  // Never touch the database while Next prerenders at build time.
  await connection();
  const db = getDb();
  const run = await getVisibleRun(db, getAppMode());
  if (!run) {
    return (
      <>
        <PageHeader
          title="Evidence"
          subtitle="Sources, volumes, golden-set agreement, failures and corrections."
        />
        <StateBlock kind="empty" />
      </>
    );
  }
  const e = await buildEvidenceInput(db);
  const collected = e.sources.reduce((s, r) => s + r.collected, 0);
  const analysed = e.sources.reduce((s, r) => s + r.analysed, 0);
  return (
    <>
      <PageHeader
        title="Evidence"
        subtitle="Sources, volumes, golden-set agreement, failures and corrections. Read-only."
      />

      <section className="mb-6 overflow-x-auto rounded-3xl border border-line bg-surface p-6">
        <h2 className="mb-1 text-lg font-medium">
          Sources and volume analysed
        </h2>
        <p className="mb-3 text-sm text-muted">
          Collected {collected} items; analysed {analysed}. Items not analysed
          were collected but not classified because of free-tier model limits.
        </p>
        <table className="w-full min-w-[720px] text-left text-sm">
          <caption className="sr-only">
            Sources, access method, verbatim status and volumes
          </caption>
          <thead className="text-muted">
            <tr>
              {[
                "Source",
                "Access",
                "Voice",
                "Verbatim text",
                "Collected",
                "Analysed",
              ].map((h) => (
                <th key={h} scope="col" className="py-2">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {e.sources.map((s) => (
              <tr key={`${s.name}-${s.voice}`} className="border-t border-line">
                <th scope="row" className="py-2 font-normal">
                  {s.name}
                </th>
                <td>{s.access.replace(/_/g, " ")}</td>
                <td>{s.voice}</td>
                <td>{s.verbatim ? "yes" : "no (summaries)"}</td>
                <td>{s.collected}</td>
                <td>{s.analysed}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="mb-6 rounded-3xl border border-line bg-surface p-6 text-sm">
        <h2 className="mb-2 text-lg font-medium">Method versions</h2>
        <p className="text-muted">
          Run {e.runId?.slice(0, 8)} ({e.runStatus}) · themes {e.themesVersion}{" "}
          · prompts {JSON.stringify(e.promptVersions)} · models{" "}
          {JSON.stringify(e.models)}
        </p>
      </section>

      <section className="mb-6 rounded-3xl border border-line bg-surface p-6 text-sm">
        <h2 className="mb-2 text-lg font-medium">Golden set (hand-labelled)</h2>
        <p className="mb-3 text-muted">
          Items labelled by hand: {e.golden.size} of 20.
        </p>
        {e.golden.summary ? (
          <>
            <ul className="mb-3 space-y-1">
              <li>Category (exact): {pct(e.golden.summary.category)}</li>
              <li>
                Repeat signal (exact): {pct(e.golden.summary.repeat_signal)}
              </li>
              <li>Top theme (exact): {pct(e.golden.summary.top_theme)}</li>
              <li>
                Theme set overlap (mean Jaccard):{" "}
                {pct(e.golden.summary.themes_overlap)}
              </li>
            </ul>
            <h3 className="mb-1 font-medium">Where the engine failed</h3>
            <ul className="list-inside list-disc text-muted">
              {e.golden.failures.length === 0 ? (
                <li>No disagreements.</li>
              ) : null}
              {e.golden.failures.map((f) => (
                <li key={f.itemId}>
                  Item {f.itemId.slice(0, 8)} ({f.fields.join(", ")}): human{" "}
                  {f.human}; engine {f.engine}.{" "}
                  {f.note
                    ? `${f.failureType}: ${f.note}${f.draftedBy === "ai" ? " (AI-drafted, reviewed by the admin)" : ""}`
                    : ""}
                </li>
              ))}
            </ul>
            <p className="mt-3 text-muted">
              Notes: {e.golden.noteStats.accepted} accepted unchanged,{" "}
              {e.golden.noteStats.edited} edited, {e.golden.noteStats.pending}{" "}
              not yet accepted, {e.golden.noteStats.none} without a note
              (optional).
            </p>
            {e.golden.aiAssist ? (
              <p className="mt-1 text-muted">
                Failure notes and correction reasons were drafted with AI
                assistance (model {e.golden.aiAssist.models.join(" and ")},
                prompt {e.golden.aiAssist.promptVersions.join(" and ")}) and
                reviewed by the admin.
              </p>
            ) : null}
          </>
        ) : (
          <p className="text-muted">Agreement has not been computed yet.</p>
        )}
      </section>

      <section className="rounded-3xl border border-line bg-surface p-6 text-sm">
        <h2 className="mb-2 text-lg font-medium">
          Places AI output was rejected or corrected
        </h2>
        <ul className="space-y-2">
          {e.corrections.length === 0 ? (
            <li className="text-muted">None recorded yet.</li>
          ) : null}
          {e.corrections.map((c) => (
            <li
              key={`${c.itemId}-${c.date}`}
              className="rounded-2xl border border-line bg-surface-2 p-3"
            >
              {c.date} · item {c.itemId.slice(0, 8)}:{" "}
              {JSON.stringify(c.aiOutput)} corrected to{" "}
              {JSON.stringify(c.correctedOutput)}.{" "}
              <span className="text-muted">Reason: {c.reason}</span>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
