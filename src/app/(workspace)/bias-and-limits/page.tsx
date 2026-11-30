import { connection } from "next/server";
import { sql } from "drizzle-orm";
import { cutThemeStats } from "@/analysis/aggregate";
import { DEFAULT_POPULATION, inPopulation, ratingBand } from "@/analysis/types";
import { PageHeader } from "@/components/PageHeader";
import { getDb } from "@/db/client";
import { referenceFacts } from "@/db/schema";
import { getAnalysisData } from "@/lib/analysis-data";

const panel = "rounded-3xl border border-line bg-surface p-6";
const pct = (n: number, d: number) =>
  d === 0 ? "n/a" : `${Math.round((n / d) * 100)}%`;

export default async function BiasPage() {
  const { run, data, themes, minN } = await getAnalysisData();
  // Never touch the database while Next prerenders at build time.
  await connection();
  const db = getDb();
  const facts = await db.select().from(referenceFacts);
  const companyRows = await db.execute(sql`
    select i.text, s.name from items i join sources s on s.id = i.source_id
    where i.voice = 'company' and not i.is_demo limit 6`);
  const pop = data.filter((i) => inPopulation(i, DEFAULT_POPULATION));
  const band = (b: string) =>
    pop.filter((i) => ratingBand(i.rating) === b).length;
  const nothingWrong = pop.filter((i) => i.nothingWentWrongButNoRebook);
  const demandSide = pop.filter((i) => i.isDemandSidePost);
  const sourceCut = cutThemeStats(
    data,
    DEFAULT_POPULATION,
    "source",
    themes.themes.map((t) => t.code),
    minN,
  );

  return (
    <>
      <PageHeader
        title="Bias and limits"
        subtitle="How the engine accounts for over-represented bad experiences and for customers who never came back."
      />

      <p
        role="note"
        className="mb-6 rounded-2xl border border-line bg-surface p-4 text-sm"
      >
        <strong>Public data cannot see silent non-returners.</strong> Primary
        research (Part 3) is required to test these findings. Everything here is
        a hypothesis to validate, not proof.
      </p>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className={panel} aria-labelledby="bias-a">
          <h2 id="bias-a" className="mb-1 text-lg font-medium">
            Bias A: public posts over-represent bad experiences
          </h2>
          <p className="mb-3 text-sm text-muted">
            What the engine does about it:
          </p>
          <ul className="mb-4 list-inside list-disc space-y-1 text-sm text-muted">
            <li>
              Collects deliberately from positive and neutral sources too (4-5
              star reviews, YouTube comments).
            </li>
            <li>
              Reports every theme per source and per rating band; no blind
              pooling.
            </li>
            <li>
              Separates prevalence (how common) from intensity (how angry).
            </li>
            <li>
              Shows shares as 95% ranges with n, and hides groups below n={minN}
              .
            </li>
          </ul>
          <p className="mb-2 text-sm font-medium">
            Rating mix of the {pop.length} analysed items
          </p>
          <ul className="space-y-2 text-sm">
            {["1-2 stars", "3 stars", "4-5 stars", "no rating"].map((b) => (
              <li key={b} className="flex items-center gap-3">
                <span className="w-24 text-muted">{b}</span>
                <span
                  className="h-3 flex-1 overflow-hidden rounded-full bg-surface-2"
                  aria-hidden="true"
                >
                  <span
                    className="block h-full rounded-full bg-accent"
                    style={{
                      width:
                        pct(band(b), pop.length) === "n/a"
                          ? "0%"
                          : pct(band(b), pop.length),
                    }}
                  />
                </span>
                <span className="w-24 text-right">
                  {band(b)} ({pct(band(b), pop.length)})
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-sm font-medium">
            Reference distribution (optional re-weighting)
          </p>
          {facts.length === 0 ? (
            <p className="text-sm text-muted">
              No outside reference values have been entered with a citation, so
              no re-weighted view is shown. Only the stratified view is used.
            </p>
          ) : (
            <ul className="space-y-1 text-sm text-muted">
              {facts.map((f) => (
                <li key={f.id}>
                  {f.key}: {f.value} (source: {f.citation}
                  {f.url ? `, ${f.url}` : ""})
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className={panel} aria-labelledby="bias-b">
          <h2 id="bias-b" className="mb-1 text-lg font-medium">
            Bias B: customers who never came back leave no trace
          </h2>
          <p className="mb-3 text-sm text-muted">
            What the engine surfaces instead:
          </p>
          <dl className="mb-4 grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-2xl border border-line bg-surface-2 p-3">
              <dt className="text-xs text-muted">
                &ldquo;Nothing went wrong, but did not rebook&rdquo;
              </dt>
              <dd className="text-2xl font-light">{nothingWrong.length}</dd>
              <dd className="text-xs text-muted">
                of {pop.length} analysed items
              </dd>
            </div>
            <div className="rounded-2xl border border-line bg-surface-2 p-3">
              <dt className="text-xs text-muted">
                Demand-side posts (people asking which service to use)
              </dt>
              <dd className="text-2xl font-light">{demandSide.length}</dd>
              <dd className="text-xs text-muted">
                of {pop.length} analysed items
              </dd>
            </div>
          </dl>
          {nothingWrong.slice(0, 3).map((i) => (
            <blockquote
              key={i.itemId}
              className="mb-2 rounded-2xl border border-line bg-surface-2 p-3 text-sm"
            >
              &ldquo;{i.evidenceQuote}&rdquo;
              <footer className="mt-1 text-xs text-muted">
                {i.source} · item {i.itemId.slice(0, 8)}
              </footer>
            </blockquote>
          ))}
          <p className="text-xs text-muted">
            These show how non-bookers decide without leaving a rating. Counts
            are by code; quotes are verbatim.
          </p>
        </section>
      </div>

      <section
        className={`${panel} mt-6 overflow-x-auto`}
        aria-labelledby="by-source"
      >
        <h2 id="by-source" className="mb-1 text-lg font-medium">
          Source mix: why numbers are never pooled blindly
        </h2>
        <p className="mb-3 text-sm text-muted">
          Each source has its own audience and rating habits, so themes are
          reported per source.
        </p>
        <table className="w-full min-w-[520px] text-left text-sm">
          <caption className="sr-only">Analysed items per source</caption>
          <thead className="text-muted">
            <tr>
              <th scope="col" className="py-2">
                Source
              </th>
              <th scope="col">Analysed items</th>
              <th scope="col">Enough for cuts (n≥{minN})</th>
            </tr>
          </thead>
          <tbody>
            {sourceCut.map((s) => (
              <tr key={s.group} className="border-t border-line">
                <th scope="row" className="py-2 font-normal">
                  {s.group}
                </th>
                <td>{s.n}</td>
                <td>{s.suppressed ? "no: insufficient data" : "yes"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className={`${panel} mt-6`} aria-labelledby="company">
        <h2 id="company" className="mb-1 text-lg font-medium">
          Company voice (kept separate)
        </h2>
        <p className="mb-3 text-sm text-muted">
          Posts from the company&apos;s own channels are never merged into
          customer counts. They are shown only as a cross-check on what the
          company says.
        </p>
        {companyRows.rows.length === 0 ? (
          <p className="text-sm text-muted">
            No company-voice items have been collected.
          </p>
        ) : (
          <ul className="space-y-2 text-sm">
            {companyRows.rows.map((r, i) => (
              <li
                key={i}
                className="rounded-2xl border border-line bg-surface-2 p-3"
              >
                {String(r.text)}
                <span className="block text-xs text-muted">
                  {String(r.name)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {run ? null : (
        <p className="mt-4 text-sm text-muted">
          No run is published yet, so counts above are empty.
        </p>
      )}
    </>
  );
}
