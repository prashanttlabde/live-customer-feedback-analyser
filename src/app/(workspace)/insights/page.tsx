import { compareReturners, themeStats } from "@/analysis/aggregate";
import { applyFilters, distinct, parseFilters } from "@/analysis/filters";
import { RANKING_RULE } from "@/analysis/scoring";
import { inPopulation, ratingBand } from "@/analysis/types";
import { Donut, StackedBars, TrendBars } from "@/components/charts";
import { PageHeader } from "@/components/PageHeader";
import { StateBlock } from "@/components/StateBlock";
import { getAnalysisData } from "@/lib/analysis-data";

const BANDS = ["1-2 stars", "3 stars", "4-5 stars", "no rating"] as const;
const select =
  "rounded-xl border border-line bg-surface-2 px-3 py-2 text-sm text-text";
function Select({
  name,
  value,
  options,
}: {
  name: string;
  value: string | null;
  options: string[];
}) {
  return (
    <label className="text-sm">
      <span className="mb-1 block text-muted">{name}</span>
      <select
        name={name.toLowerCase()}
        defaultValue={value ?? ""}
        className={select}
      >
        <option value="">All</option>
        {options.map((o) => (
          <option key={o}>{o}</option>
        ))}
      </select>
    </label>
  );
}

const pct = (v: number | undefined | null) =>
  v === null || v === undefined
    ? "insufficient data"
    : `${(v * 100).toFixed(0)}%`;

export default async function InsightsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const filters = parseFilters(await searchParams);
  const { run, data, themes, minN } = await getAnalysisData();
  const subtitle =
    "Interactive view of every count, computed by code from the data.";
  if (!run || data.length === 0) {
    return (
      <>
        <PageHeader title="Insights" subtitle={subtitle} />
        <StateBlock kind="empty" />
      </>
    );
  }

  const population = {
    includeInstahelp: filters.includeInstahelp,
    includeOffTopic: false,
  };
  const pool = data.filter((i) => inPopulation(i, population));
  const selection = applyFilters(pool, filters);
  const label = new Map(themes.themes.map((t) => [t.code, t.label]));
  const shown =
    filters.themes.length > 0
      ? filters.themes
      : themes.themes.map((t) => t.code).filter((c) => c !== "T17");
  const stats = themeStats(selection, shown, minN);
  const unhappy = selection.filter(
    (i) => i.rating !== null && i.rating <= 2,
  ).length;

  const rows = shown
    .map((code) => {
      const carrying = selection.filter((i) => i.themes.includes(code));
      return {
        label: `${code} ${label.get(code)}`,
        total: carrying.length,
        parts: BANDS.map((b) => ({
          name: b,
          value: carrying.filter((i) => ratingBand(i.rating) === b).length,
        })),
      };
    })
    .filter((r) => r.total > 0)
    .sort((a, b) => b.total - a.total)
    .slice(0, 12);

  const primary = new Map<string, number>();
  for (const i of selection)
    primary.set(i.themes[0], (primary.get(i.themes[0]) ?? 0) + 1);
  const sorted = [...primary].sort((a, b) => b[1] - a[1]);
  const slices = [
    ...sorted.slice(0, 6).map(([code, value]) => ({
      label: `${code} ${label.get(code) ?? ""}`.trim(),
      value,
    })),
    ...(sorted.length > 6
      ? [
          {
            label: "Other themes",
            value: sorted.slice(6).reduce((s, [, v]) => s + v, 0),
          },
        ]
      : []),
  ];

  const months = new Map<string, number>();
  for (const i of selection)
    if (i.postedAt)
      months.set(
        i.postedAt.toISOString().slice(0, 7),
        (months.get(i.postedAt.toISOString().slice(0, 7)) ?? 0) + 1,
      );
  const trend = [...months]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .slice(-18)
    .map(([l, value]) => ({ label: l, value }));

  const cmp = compareReturners(
    selection,
    { includeInstahelp: true, includeOffTopic: true },
    shown,
    minN,
  );
  const opt = (pick: Parameters<typeof distinct>[1]) => distinct(pool, pick);

  return (
    <>
      <PageHeader title="Insights" subtitle={subtitle} />
      <p className="mb-4 max-w-4xl rounded-2xl border border-line bg-surface p-4 text-xs text-muted">
        <strong className="text-text">Ranking rule: </strong>
        {RANKING_RULE}
      </p>

      <form
        method="get"
        action="/insights"
        className="mb-6 space-y-3 rounded-3xl border border-line bg-surface p-5"
      >
        <div className="flex flex-wrap items-end gap-3">
          <Select
            name="Source"
            value={filters.source}
            options={opt((i) => i.source)}
          />
          <label className="text-sm">
            <span className="mb-1 block text-muted">Band</span>
            <select
              name="band"
              defaultValue={filters.band ?? ""}
              className={select}
            >
              <option value="">All</option>
              {BANDS.map((b) => (
                <option key={b}>{b}</option>
              ))}
            </select>
          </label>
          <Select
            name="Category"
            value={filters.category}
            options={opt((i) => i.category)}
          />
          <Select
            name="City"
            value={filters.city}
            options={opt((i) => i.city ?? "unknown")}
          />
          <Select
            name="Household"
            value={filters.household}
            options={opt((i) => i.householdType)}
          />
          <Select
            name="Channel"
            value={filters.channel}
            options={opt((i) => i.discoveryChannel)}
          />
          <Select
            name="Repeat"
            value={filters.repeat}
            options={opt((i) => i.repeatSignal)}
          />
          <label className="text-sm">
            <span className="mb-1 block text-muted">From</span>
            <input
              type="date"
              name="from"
              defaultValue={filters.from ?? ""}
              className={select}
            />
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-muted">To</span>
            <input
              type="date"
              name="to"
              defaultValue={filters.to ?? ""}
              className={select}
            />
          </label>
        </div>
        <details>
          <summary className="cursor-pointer text-sm text-accent-text">
            Themes shown ({shown.length})
          </summary>
          <div className="mt-2 flex flex-wrap gap-3 text-sm">
            {themes.themes
              .filter((t) => t.code !== "T17")
              .map((t) => (
                <label key={t.code} className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    name="themes"
                    value={t.code}
                    defaultChecked={filters.themes.includes(t.code)}
                  />
                  {t.code} {t.label}
                </label>
              ))}
          </div>
        </details>
        <label className="inline-flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            name="instahelp"
            value="1"
            defaultChecked={filters.includeInstahelp}
          />
          Include InstaHelp (excluded from the metric by default)
        </label>
        <div className="flex gap-3">
          <button
            type="submit"
            className="rounded-full bg-accent-strong px-5 py-2 text-sm font-medium text-white"
          >
            Apply filters
          </button>
          <a href="/insights" className="px-3 py-2 text-sm text-accent-text">
            Reset
          </a>
        </div>
      </form>

      <section
        aria-label="Key numbers"
        className="mb-6 grid gap-4 sm:grid-cols-3"
      >
        {[
          [
            "Items in selection",
            `${selection.length}`,
            `of ${pool.length} analysed (n shown on every chart)`,
          ],
          [
            "Unhappy-rating items (1-2 stars)",
            `${unhappy}`,
            selection.length
              ? `${pct(unhappy / selection.length)} of selection`
              : "",
          ],
          [
            "Themes shown",
            `${shown.length}`,
            "off-topic items (T17) are excluded",
          ],
        ].map(([k, v, note]) => (
          <div
            key={k}
            className="rounded-3xl border border-line bg-surface p-6"
          >
            <p className="text-sm text-muted">{k}</p>
            <p className="mt-2 text-3xl font-light">{v}</p>
            <p className="mt-1 text-xs text-muted">{note}</p>
          </div>
        ))}
      </section>

      {selection.length < minN ? (
        <p className="mb-4 rounded-2xl border border-line bg-surface p-4 text-sm text-muted">
          Insufficient data: fewer than {minN} items match these filters, so
          shares are hidden.
        </p>
      ) : null}

      <div className="mb-6 grid gap-6 lg:grid-cols-2">
        <section className="rounded-3xl border border-line bg-surface p-6">
          <h2 className="mb-1 text-lg font-medium">Themes by rating band</h2>
          <p className="mb-3 text-xs text-muted">
            Items carrying each theme, split by rating band (n=
            {selection.length}).
          </p>
          <StackedBars
            rows={rows}
            seriesNames={[...BANDS]}
            title="Items per theme split by rating band"
          />
        </section>
        <section className="space-y-6 rounded-3xl border border-line bg-surface p-6">
          <div>
            <h2 className="mb-1 text-lg font-medium">Main theme share</h2>
            <p className="mb-3 text-xs text-muted">
              The first-listed theme of each item (n={selection.length}).
            </p>
            <Donut slices={slices} title="Share of items by main theme" />
          </div>
          <div>
            <h2 className="mb-1 text-lg font-medium">Items over time</h2>
            <p className="mb-3 text-xs text-muted">
              Items with a posting date, by month (n=
              {trend.reduce((s, p) => s + p.value, 0)}).
            </p>
            <TrendBars points={trend} title="Items per month" />
          </div>
        </section>
      </div>

      <section className="mb-6 overflow-x-auto rounded-3xl border border-line bg-surface p-6">
        <h2 className="mb-3 text-lg font-medium">
          Theme prevalence with 95% intervals
        </h2>
        <table className="w-full min-w-[640px] text-left text-sm">
          <caption className="sr-only">
            Prevalence, interval and intensity per theme
          </caption>
          <thead className="text-muted">
            <tr>
              <th scope="col" className="py-2">
                Theme
              </th>
              <th scope="col">Items</th>
              <th scope="col">Share (95% range)</th>
              <th scope="col">Intensity (mean |sentiment|)</th>
            </tr>
          </thead>
          <tbody>
            {stats.map((s) => (
              <tr key={s.theme} className="border-t border-line">
                <th scope="row" className="py-2 font-normal">
                  {s.theme} {label.get(s.theme)}
                </th>
                <td>
                  {s.suppressed ? "insufficient data" : `${s.k} of ${s.n}`}
                </td>
                <td>
                  {s.interval
                    ? `${pct(s.interval.share)} (${pct(s.interval.low)} to ${pct(s.interval.high)})`
                    : "insufficient data"}
                </td>
                <td>{s.intensity === null ? "n/a" : s.intensity.toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="rounded-3xl border border-line bg-surface p-6">
        <h2 className="mb-1 text-lg font-medium">Returners vs non-returners</h2>
        <p className="mb-3 text-xs text-muted">
          Returners (repeated, intends to repeat): n={cmp.returnersN}.
          Non-returners (lapsed, switched away): n={cmp.nonReturnersN}. No
          rebooking signal in the text (excluded): n={cmp.unclearExcluded}.
        </p>
        {cmp.suppressed ? (
          <p className="text-sm text-muted">
            Insufficient data: one of the groups has fewer than {minN} items, so
            the comparison is hidden.
          </p>
        ) : (
          <table className="w-full min-w-[640px] text-left text-sm">
            <caption className="sr-only">
              Theme prevalence among returners and non-returners
            </caption>
            <thead className="text-muted">
              <tr>
                <th scope="col" className="py-2">
                  Theme
                </th>
                <th scope="col">Returners</th>
                <th scope="col">Non-returners</th>
                <th scope="col">Clearly different?</th>
              </tr>
            </thead>
            <tbody>
              {cmp.rows.map((r) => (
                <tr key={r.theme} className="border-t border-line">
                  <th scope="row" className="py-2 font-normal">
                    {r.theme} {label.get(r.theme)}
                  </th>
                  <td>{pct(r.returners.interval?.share)}</td>
                  <td>{pct(r.nonReturners.interval?.share)}</td>
                  <td>
                    {r.distinguishable
                      ? "Yes: 95% ranges do not overlap"
                      : "No"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </>
  );
}
