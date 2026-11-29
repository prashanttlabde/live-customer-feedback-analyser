import { ImportForm } from "@/components/ImportForm";
import { PageHeader } from "@/components/PageHeader";
import { getDb } from "@/db/client";
import { requireAdminMode } from "@/lib/admin-page";
import { listSources } from "@/pipeline/ingest";
import { collectionStats } from "@/pipeline/stats";

export default async function ImportPage() {
  await requireAdminMode();
  const db = getDb();
  const [stats, sources] = await Promise.all([
    collectionStats(db),
    listSources(db),
  ]);
  const pct =
    stats.keptShare.share === null
      ? "n/a"
      : `${(stats.keptShare.share * 100).toFixed(1)}%`;

  return (
    <>
      <PageHeader
        title="Import and collection stats"
        subtitle="Connectors (Apple, Play, YouTube) run from the CLI: pnpm pipeline:collect. Manual sources are imported here."
      />
      <div className="grid gap-6 lg:grid-cols-2">
        <ImportForm
          sourceNames={sources.map((s) => s.name)}
          tokenRequired={Boolean(process.env.ADMIN_TOKEN)}
        />
        <section className="space-y-4 rounded-3xl border border-line bg-surface p-6 text-sm">
          <h2 className="text-lg font-medium">Collection stats</h2>
          <p className="text-muted">
            Date range: {stats.dateRange.from ?? "none"} to{" "}
            {stats.dateRange.to ?? "none"} · Kept after clean and dedupe:{" "}
            {stats.keptShare.kept} of {stats.keptShare.received} received ({pct}
            ), counting every import attempt.
          </p>
          <table className="w-full text-left">
            <caption className="sr-only">Items per source</caption>
            <thead className="text-muted">
              <tr>
                <th className="py-1">Source</th>
                <th>Voice</th>
                <th className="text-right">Collected</th>
                <th className="text-right">Kept (India)</th>
                <th className="text-right">Excluded</th>
              </tr>
            </thead>
            <tbody>
              {stats.perSource.map((r) => (
                <tr
                  key={`${r.source}-${r.voice}`}
                  className="border-t border-line"
                >
                  <td className="py-1">{r.source}</td>
                  <td>{r.voice}</td>
                  <td className="text-right">{r.collected}</td>
                  <td className="text-right">{r.kept}</td>
                  <td className="text-right">{r.excluded}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <table className="w-full text-left">
            <caption className="sr-only">Items per rating band</caption>
            <thead className="text-muted">
              <tr>
                <th className="py-1">Rating band</th>
                <th className="text-right">Items</th>
              </tr>
            </thead>
            <tbody>
              {stats.perRatingBand.map((r) => (
                <tr key={r.band} className="border-t border-line">
                  <td className="py-1">{r.band}</td>
                  <td className="text-right">{r.items}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>
    </>
  );
}
