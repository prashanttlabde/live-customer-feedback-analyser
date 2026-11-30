import { connection } from "next/server";
import { sql } from "drizzle-orm";
import Link from "next/link";
import { PageHeader } from "@/components/PageHeader";
import { StateBlock } from "@/components/StateBlock";
import { getDb } from "@/db/client";
import { getAppMode } from "@/lib/config";
import { collectionStats } from "@/pipeline/stats";
import { getVisibleRun } from "@/lib/visible-run";

const PAGE_SIZE = 25;
const BANDS = ["1-2", "3", "4-5"] as const;

type Params = {
  source?: string;
  category?: string;
  repeat?: string;
  band?: string;
  q?: string;
  page?: string;
};

const select =
  "rounded-xl border border-line bg-surface-2 px-3 py-2 text-sm text-text";

export default async function DataPage({
  searchParams,
}: {
  searchParams: Promise<Params>;
}) {
  const params = await searchParams;
  // Never touch the database while Next prerenders at build time.
  await connection();
  const db = getDb();
  const run = await getVisibleRun(db, getAppMode());
  if (!run) {
    return (
      <>
        <PageHeader
          title="Data explorer"
          subtitle="Read-only view of the latest approved run."
        />
        <StateBlock kind="empty" />
      </>
    );
  }

  const page = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);
  const conditions = [
    sql`c.prompt_version = ${run.promptVersion}`,
    sql`c.themes_version = ${run.themesVersion}`,
    sql`c.model = ${run.model}`,
    sql`not i.is_demo`,
    sql`i.in_scope_india`,
    sql`i.voice = 'customer'`,
  ];
  if (params.source) conditions.push(sql`s.name = ${params.source}`);
  if (params.category) conditions.push(sql`c.category = ${params.category}`);
  if (params.repeat) conditions.push(sql`c.repeat_signal = ${params.repeat}`);
  if (params.band === "1-2") conditions.push(sql`i.rating <= 2`);
  if (params.band === "3") conditions.push(sql`i.rating = 3`);
  if (params.band === "4-5") conditions.push(sql`i.rating >= 4`);
  const q = params.q?.trim().slice(0, 100);
  if (q)
    conditions.push(
      sql`(i.tsv @@ plainto_tsquery('simple', ${q}) or c.evidence_quote ilike ${"%" + q.replace(/[%_]/g, "") + "%"})`,
    );
  const where = sql.join(conditions, sql` and `);

  const [rows, total, filterOptions, stats] = await Promise.all([
    db.execute(sql`
      select i.id, s.name as source, s.allow_raw_text_download as allow_raw, i.text, i.rating, i.posted_at, i.public_url,
             c.category, c.themes, c.repeat_signal, c.evidence_quote
      from classifications c join items i on i.id = c.item_id join sources s on s.id = i.source_id
      where ${where}
      order by i.posted_at desc nulls last, i.id
      limit ${PAGE_SIZE} offset ${(page - 1) * PAGE_SIZE}`),
    db.execute(
      sql`select count(*)::int n from classifications c join items i on i.id = c.item_id join sources s on s.id = i.source_id where ${where}`,
    ),
    db.execute(sql`
      select array_agg(distinct s.name) as sources, array_agg(distinct c.category) as categories, array_agg(distinct c.repeat_signal) as signals
      from classifications c join items i on i.id = c.item_id join sources s on s.id = i.source_id
      where c.prompt_version = ${run.promptVersion} and c.themes_version = ${run.themesVersion} and c.model = ${run.model} and not i.is_demo and i.in_scope_india and i.voice = 'customer'`),
    collectionStats(db),
  ]);
  const count = Number(total.rows[0]?.n ?? 0);
  const pages = Math.max(1, Math.ceil(count / PAGE_SIZE));
  const opts = filterOptions.rows[0] as {
    sources: string[] | null;
    categories: string[] | null;
    signals: string[] | null;
  };
  const link = (p: number) => {
    const next = new URLSearchParams(
      Object.entries(params).filter(([k, v]) => v && k !== "page") as [
        string,
        string,
      ][],
    );
    next.set("page", String(p));
    return `/data?${next.toString()}`;
  };
  const kept =
    stats.keptShare.share === null
      ? "n/a"
      : `${(stats.keptShare.share * 100).toFixed(0)}%`;

  return (
    <>
      <PageHeader
        title="Data explorer"
        subtitle="Read-only view of the latest approved run. Full text appears only for sources where raw-text download is enabled; otherwise a short quote is shown."
      />

      <section
        aria-labelledby="stats"
        className="mb-8 grid gap-4 lg:grid-cols-3"
      >
        <h2 id="stats" className="sr-only">
          Collection stats
        </h2>
        <div className="rounded-3xl border border-line bg-surface p-5 text-sm">
          <p className="mb-1 font-medium">Items per source</p>
          <p className="mb-2 text-xs text-muted">
            Collected {stats.totals.collected} · kept (India){" "}
            {stats.totals.kept} · excluded as non-India {stats.totals.excluded}.
            Excluded items stay in the database but are left out of analysis,
            rankings and downloads.
          </p>
          <table className="w-full text-left text-xs">
            <caption className="sr-only">
              Items collected, kept and excluded per source
            </caption>
            <thead className="text-muted">
              <tr>
                <th scope="col" className="py-1">
                  Source
                </th>
                <th scope="col" className="text-right">
                  Collected
                </th>
                <th scope="col" className="text-right">
                  Kept (India)
                </th>
                <th scope="col" className="text-right">
                  Excluded
                </th>
              </tr>
            </thead>
            <tbody>
              {stats.perSource.map((r) => (
                <tr
                  key={`${r.source}-${r.voice}`}
                  className="border-t border-line"
                >
                  <th scope="row" className="py-1 font-normal text-muted">
                    {r.source}
                  </th>
                  <td className="text-right text-text">{r.collected}</td>
                  <td className="text-right text-text">{r.kept}</td>
                  <td className="text-right text-text">{r.excluded}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="rounded-3xl border border-line bg-surface p-5 text-sm">
          <p className="mb-2 font-medium">Items per rating band</p>
          <ul className="space-y-1 text-muted">
            {stats.perRatingBand.map((r) => (
              <li key={r.band} className="flex justify-between gap-3">
                <span>{r.band}</span>
                <span className="text-text">{r.items}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="rounded-3xl border border-line bg-surface p-5 text-sm text-muted">
          <p className="mb-2 font-medium text-text">Collection window</p>
          <p>
            Date range: {stats.dateRange.from ?? "none"} to{" "}
            {stats.dateRange.to ?? "none"}
          </p>
          <p className="mt-2">
            Kept after cleaning and de-duplication: {stats.keptShare.kept} of{" "}
            {stats.keptShare.received} received ({kept}), counting imports that
            added items.
          </p>
        </div>
      </section>

      <form
        method="get"
        action="/data"
        className="mb-4 flex flex-wrap items-end gap-3"
      >
        <label className="text-sm">
          <span className="mb-1 block text-muted">Source</span>
          <select
            name="source"
            defaultValue={params.source ?? ""}
            className={select}
          >
            <option value="">All</option>
            {(opts.sources ?? []).sort().map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          <span className="mb-1 block text-muted">Category</span>
          <select
            name="category"
            defaultValue={params.category ?? ""}
            className={select}
          >
            <option value="">All</option>
            {(opts.categories ?? []).sort().map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          <span className="mb-1 block text-muted">Repeat signal</span>
          <select
            name="repeat"
            defaultValue={params.repeat ?? ""}
            className={select}
          >
            <option value="">All</option>
            {(opts.signals ?? []).sort().map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          <span className="mb-1 block text-muted">Rating</span>
          <select
            name="band"
            defaultValue={params.band ?? ""}
            className={select}
          >
            <option value="">All</option>
            {BANDS.map((b) => (
              <option key={b} value={b}>
                {b} stars
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          <span className="mb-1 block text-muted">Search text</span>
          <input
            name="q"
            defaultValue={params.q ?? ""}
            maxLength={100}
            className={select}
          />
        </label>
        <button
          type="submit"
          className="rounded-full bg-accent-strong px-5 py-2 text-sm font-medium text-white"
        >
          Apply
        </button>
        <Link href="/data" className="px-3 py-2 text-sm text-accent-text">
          Reset
        </Link>
      </form>

      <p className="mb-2 text-sm text-muted">
        {count} items match. Page {page} of {pages}.
      </p>
      {count === 0 ? (
        <StateBlock
          kind="empty"
          title="No items match"
          body="Try clearing a filter."
        />
      ) : (
        <div className="overflow-x-auto rounded-3xl border border-line bg-surface">
          <table className="w-full min-w-[900px] text-left text-sm">
            <caption className="sr-only">Analysed items</caption>
            <thead className="text-muted">
              <tr>
                {[
                  "Source",
                  "Date",
                  "Rating",
                  "Category",
                  "Themes",
                  "Repeat signal",
                  "Evidence",
                  "Link",
                ].map((h) => (
                  <th key={h} scope="col" className="p-3">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.rows.map((r) => (
                <tr
                  key={String(r.id)}
                  className="border-t border-line align-top"
                >
                  <td className="p-3">{String(r.source)}</td>
                  <td className="p-3 whitespace-nowrap">
                    {r.posted_at
                      ? new Date(String(r.posted_at)).toISOString().slice(0, 10)
                      : ""}
                  </td>
                  <td className="p-3">
                    {r.rating === null ? "" : String(r.rating)}
                  </td>
                  <td className="p-3">{String(r.category)}</td>
                  <td className="p-3">
                    {((r.themes as string[]) ?? []).join(", ")}
                  </td>
                  <td className="p-3">{String(r.repeat_signal)}</td>
                  <td className="max-w-md p-3">
                    {r.allow_raw ? (
                      <p className="whitespace-pre-wrap">{String(r.text)}</p>
                    ) : (
                      <p>
                        &ldquo;
                        {String(r.evidence_quote)
                          .split(/\s+/)
                          .slice(0, 20)
                          .join(" ")}
                        &rdquo;
                      </p>
                    )}
                  </td>
                  <td className="p-3">
                    {r.public_url ? (
                      <a
                        href={String(r.public_url)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-accent-text underline"
                      >
                        open
                      </a>
                    ) : (
                      ""
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <nav
        aria-label="Pagination"
        className="mt-4 flex items-center gap-3 text-sm"
      >
        {page > 1 ? (
          <Link
            href={link(page - 1)}
            className="rounded-full border border-line px-4 py-2 hover:bg-surface-2"
          >
            Previous
          </Link>
        ) : null}
        {page < pages ? (
          <Link
            href={link(page + 1)}
            className="rounded-full border border-line px-4 py-2 hover:bg-surface-2"
          >
            Next
          </Link>
        ) : null}
      </nav>
    </>
  );
}
