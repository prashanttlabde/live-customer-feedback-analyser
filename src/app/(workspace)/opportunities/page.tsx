import { connection } from "next/server";
import { themeStats } from "@/analysis/aggregate";
import { rankOpportunities, RANKING_RULE } from "@/analysis/scoring";
import { DEFAULT_POPULATION, inPopulation } from "@/analysis/types";
import { PageHeader } from "@/components/PageHeader";
import { StateBlock } from "@/components/StateBlock";
import { getDb } from "@/db/client";
import { opportunityConfig } from "@/db/schema";
import { getAnalysisData } from "@/lib/analysis-data";

const pct = (v: number | null | undefined) =>
  v === null || v === undefined ? "n/a" : `${(v * 100).toFixed(0)}%`;

export default async function OpportunitiesPage() {
  const { run, data, themes, minN } = await getAnalysisData();
  const subtitle =
    "Opportunity areas ranked by a printed rule. Out-of-bounds themes are listed separately.";
  if (!run || data.length === 0) {
    return (
      <>
        <PageHeader title="Opportunities" subtitle={subtitle} />
        <StateBlock kind="empty" />
      </>
    );
  }
  const pop = data.filter((i) => inPopulation(i, DEFAULT_POPULATION));
  const codes = themes.themes
    .filter((t) => t.code !== "T17")
    .map((t) => t.code);
  const stats = themeStats(pop, codes, minN);
  const label = new Map(themes.themes.map((t) => [t.code, t.label]));
  // Never touch the database while Next prerenders at build time.
  await connection();
  const rows = await getDb().select().from(opportunityConfig);
  const ranking = rankOpportunities(
    stats,
    rows.map((r) => ({
      theme: r.themeCode,
      label: label.get(r.themeCode) ?? r.themeCode,
      controllability: r.controllability,
      linkToMetric: r.linkToMetric,
      rationale: r.rationale,
      confirmedByAdmin: r.confirmedByAdmin,
    })),
  );
  const interval = new Map(stats.map((s) => [s.theme, s.interval]));

  return (
    <>
      <PageHeader title="Opportunities" subtitle={subtitle} />
      <p className="mb-4 max-w-4xl rounded-2xl border border-line bg-surface p-4 text-xs text-muted">
        <strong className="text-text">Ranking rule: </strong>
        {RANKING_RULE} Based on n={pop.length} analysed customer items.
        Controllability and link values are the analyst&apos;s proposals with
        the rationale shown; they are editable.
      </p>

      <section className="mb-8 overflow-x-auto rounded-3xl border border-line bg-surface">
        <table className="w-full min-w-[900px] text-left text-sm">
          <caption className="sr-only">Ranked opportunity areas</caption>
          <thead className="text-muted">
            <tr>
              {[
                "Rank",
                "Theme",
                "Prevalence (95% range)",
                "Intensity",
                "Controllability (0-3)",
                "Link to metric (1-3)",
                "Score",
                "Rationale",
              ].map((h) => (
                <th key={h} scope="col" className="p-3">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ranking.ranked.length === 0 ? (
              <tr>
                <td colSpan={8} className="p-4 text-muted">
                  No themes ranked yet (insufficient data or no confirmed
                  scoring).
                </td>
              </tr>
            ) : null}
            {ranking.ranked.map((r, i) => {
              const iv = interval.get(r.theme);
              return (
                <tr key={r.theme} className="border-t border-line align-top">
                  <td className="p-3">{i + 1}</td>
                  <th scope="row" className="p-3 font-medium">
                    {r.theme} {r.label}
                  </th>
                  <td className="p-3">
                    {pct(r.prevalence)} ({pct(iv?.low)} to {pct(iv?.high)})
                  </td>
                  <td className="p-3">{r.intensity.toFixed(2)}</td>
                  <td className="p-3">{r.controllability}</td>
                  <td className="p-3">{r.linkToMetric}</td>
                  <td className="p-3 font-medium">{r.score.toFixed(2)}</td>
                  <td className="max-w-sm p-3 text-xs text-muted">
                    {r.rationale}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      <section className="rounded-3xl border border-line bg-surface p-6">
        <h2 className="mb-1 text-lg font-medium">
          Out of bounds (shown as evidence, not ranked)
        </h2>
        <p className="mb-3 text-sm text-muted">
          These themes need a lever the solution cannot use: discounts, coupons,
          memberships, pricing, or professional earnings or management.
        </p>
        <ul className="space-y-2 text-sm">
          {ranking.outOfBounds.length === 0 ? (
            <li className="text-muted">None.</li>
          ) : null}
          {ranking.outOfBounds.map((o) => (
            <li
              key={o.theme}
              className="rounded-2xl border border-line bg-surface-2 p-3"
            >
              <strong>
                {o.theme} {o.label}
              </strong>
              : {pct(o.prevalence)} of analysed items.{" "}
              <span className="text-muted">{o.rationale}</span>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
