import { PageHeader } from "@/components/PageHeader";
import { StateBlock } from "@/components/StateBlock";
import { getAnalysisData } from "@/lib/analysis-data";
import {
  applyJourneyFilters,
  crossTab,
  repeatGroup,
  stepSummary,
  type JourneyFilters,
  type TaggedItem,
} from "@/journey/analysis";
import { loadJourney } from "@/journey/load";
import { PHASE_LABEL, STEPS } from "@/journey/steps";
import { ratingBand } from "@/analysis/types";

type Raw = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) =>
  (Array.isArray(v) ? v[0] : v) || null;
const select =
  "rounded-xl border border-line bg-surface-2 px-3 py-2 text-sm text-text";
const pct = (v: number | undefined | null) =>
  v === null || v === undefined
    ? "insufficient data"
    : `${(v * 100).toFixed(0)}%`;
const distinct = (items: TaggedItem[], pick: (t: TaggedItem) => string) =>
  [...new Set(items.map(pick))].sort();

function CrossTabTable({
  title,
  tab,
  heat = false,
  label,
}: {
  title: string;
  tab: ReturnType<typeof crossTab>;
  heat?: boolean;
  label: Map<string, string>;
}) {
  const max = Math.max(
    1,
    ...tab.rows.flatMap((r) => r.cells.map((x) => x ?? 0)),
  );
  return (
    <section className="mb-6 overflow-x-auto rounded-3xl border border-line bg-surface p-6">
      <h2 className="mb-3 text-lg font-medium">{title}</h2>
      <table className="w-full min-w-[640px] text-left text-sm">
        <caption className="sr-only">{title}</caption>
        <thead className="text-muted">
          <tr>
            <th scope="col" className="py-2">
              Step
            </th>
            {tab.columns.map((c) => (
              <th key={c.key} scope="col" className="px-2">
                {heat
                  ? `${c.key} ${label.get(c.key) ?? ""}`.trim().slice(0, 22)
                  : c.key.slice(0, 26)}{" "}
                <span className="block text-xs font-normal">
                  n={c.total}
                  {c.suppressed ? " (insufficient data)" : ""}
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {tab.rows.map((r) => (
            <tr key={r.step} className="border-t border-line">
              <th scope="row" className="py-2 font-normal">
                {r.step} {r.label}
              </th>
              {r.cells.map((v, i) => (
                <td
                  key={tab.columns[i].key}
                  className="px-2"
                  style={
                    heat && v
                      ? { background: `rgba(79,109,245,${(0.55 * v) / max})` }
                      : undefined
                  }
                >
                  {v === null ? "n/a" : v}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

export default async function JourneyPage({
  searchParams,
}: {
  searchParams: Promise<Raw>;
}) {
  const raw = await searchParams;
  const filters: JourneyFilters = {
    source: one(raw.source),
    band: one(raw.band),
    category: one(raw.category),
    city: one(raw.city),
    household: one(raw.household),
    stage: one(raw.stage),
    from: one(raw.from),
    to: one(raw.to),
    lens: one(raw.lens) === "post" ? "post" : "all",
  };
  const selectedStep = one(raw.step);
  const { run, tagged } = await loadJourney();
  const { themes, minN } = await getAnalysisData();
  const subtitle =
    "Customer-voice items segregated by journey step, for metric-tree work.";
  const banner = (
    <p
      role="note"
      className="mb-6 rounded-2xl border border-line bg-surface p-4 text-sm"
    >
      Counts show what people write about, not where customers drop off. Public
      posts over-represent bad experiences, and silent non-returners are
      invisible.
    </p>
  );
  if (!run || tagged.length === 0) {
    return (
      <>
        <PageHeader title="Journey" subtitle={subtitle} />
        {banner}
        <StateBlock
          kind="empty"
          title="No journey data yet"
          body="Journey tags appear after the journey step is run and approved."
        />
      </>
    );
  }

  const selection = applyJourneyFilters(tagged, filters);
  const summary = stepSummary(selection, minN, filters.lens);
  const label = new Map(themes.themes.map((t) => [t.code, t.label]));
  const stepLabel = new Map(STEPS.map((s) => [s.code, s.label]));
  const bySource = crossTab(selection, filters.lens, (t) => [t.source], minN);
  const byBand = crossTab(
    selection,
    filters.lens,
    (t) => [ratingBand(t.rating)],
    minN,
  );
  const byTheme = crossTab(selection, filters.lens, (t) => t.themes, minN);
  const byRepeat = crossTab(selection, filters.lens, repeatGroup, minN);
  const params = new URLSearchParams(
    Object.entries(raw).filter(([k, v]) => v && k !== "step") as [
      string,
      string,
    ][],
  );
  const stepHref = (code: string) =>
    `/journey?${new URLSearchParams({ ...Object.fromEntries(params), step: code }).toString()}`;
  const lensHref = (lens: string) =>
    `/journey?${new URLSearchParams({ ...Object.fromEntries(params), lens }).toString()}`;

  const detail = selectedStep
    ? selection.filter((t) => t.primaryStep === selectedStep)
    : [];
  const detailThemes = new Map<string, number>();
  for (const t of detail)
    for (const c of t.themes)
      detailThemes.set(c, (detailThemes.get(c) ?? 0) + 1);
  const topThemes = [...detailThemes].sort((a, b) => b[1] - a[1]).slice(0, 5);
  const quotes = [...detail]
    .sort((a, b) => b.confidence - a.confidence)
    .slice(0, 4);
  return (
    <>
      <PageHeader title="Journey" subtitle={subtitle} />
      {banner}
      <form
        method="get"
        action="/journey"
        className="mb-6 flex flex-wrap items-end gap-3 rounded-3xl border border-line bg-surface p-5"
      >
        {(
          [
            ["source", "Source", distinct(tagged, (t) => t.source)],
            [
              "band",
              "Rating band",
              ["1-2 stars", "3 stars", "4-5 stars", "no rating"],
            ],
            ["category", "Category", distinct(tagged, (t) => t.category)],
            ["city", "City", distinct(tagged, (t) => t.city ?? "unknown")],
            [
              "household",
              "Household",
              distinct(tagged, (t) => t.householdType),
            ],
            ["stage", "User stage", ["new_user", "existing_user", "unknown"]],
          ] as [string, string, string[]][]
        ).map(([name, text, options]) => (
          <label key={name} className="text-sm">
            <span className="mb-1 block text-muted">{text}</span>
            <select
              name={name}
              defaultValue={one(raw[name]) ?? ""}
              className={select}
            >
              <option value="">All</option>
              {options.map((o) => (
                <option key={o}>{o}</option>
              ))}
            </select>
          </label>
        ))}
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
        <input type="hidden" name="lens" value={filters.lens} />
        <button
          type="submit"
          className="rounded-full bg-accent-strong px-5 py-2 text-sm font-medium text-white"
        >
          Apply
        </button>
        <a href="/journey" className="px-3 py-2 text-sm text-accent-text">
          Reset
        </a>
      </form>

      <div className="mb-4 flex flex-wrap items-center gap-3 text-sm">
        <span className="text-muted">Metric lens:</span>
        <a
          href={lensHref("all")}
          aria-current={filters.lens === "all" ? "true" : undefined}
          className={`rounded-full border px-4 py-1.5 ${filters.lens === "all" ? "border-accent bg-accent-strong text-white" : "border-line text-muted"}`}
        >
          All steps
        </a>
        <a
          href={lensHref("post")}
          aria-current={filters.lens === "post" ? "true" : undefined}
          className={`rounded-full border px-4 py-1.5 ${filters.lens === "post" ? "border-accent bg-accent-strong text-white" : "border-line text-muted"}`}
        >
          Post-service and return only
        </a>
        <span className="text-muted">
          n={selection.length} tagged items: {summary.assigned} assigned to a
          step, {summary.unassigned} unassigned (shown as a count, excluded from
          step shares).
        </span>
      </div>

      <section aria-label="Journey steps" className="mb-8">
        <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
          {summary.steps.map((s) => (
            <li key={s.step}>
              <a
                href={stepHref(s.step)}
                aria-current={selectedStep === s.step ? "true" : undefined}
                className={`block h-full rounded-2xl border p-4 text-sm ${selectedStep === s.step ? "border-accent" : "border-line"} bg-surface hover:bg-surface-2`}
              >
                <p className="text-xs text-muted">
                  {s.step} · {s.phaseLabel}
                </p>
                <p className="mt-1 font-medium">{s.label}</p>
                <p className="mt-2 text-xs text-muted">
                  n={s.n}
                  {s.suppressed ? " · insufficient data" : ""}
                </p>
                {s.share ? (
                  <p className="text-xs">
                    share {pct(s.share.share)} ({pct(s.share.low)} to{" "}
                    {pct(s.share.high)})
                  </p>
                ) : null}
                <p className="mt-1 text-xs text-muted">
                  pain {s.experience.pain} · neutral {s.experience.neutral} ·
                  delight {s.experience.delight} · mixed {s.experience.mixed}
                </p>
                <p className="text-xs text-muted">
                  mean sentiment{" "}
                  {s.meanSentiment === null
                    ? "n/a"
                    : s.meanSentiment.toFixed(2)}
                </p>
              </a>
            </li>
          ))}
        </ol>
      </section>

      {selectedStep ? (
        <section
          className="mb-8 rounded-3xl border border-line bg-surface p-6 text-sm"
          aria-label="Step detail"
        >
          <h2 className="mb-1 text-lg font-medium">
            {selectedStep} {stepLabel.get(selectedStep)}
          </h2>
          <p className="mb-3 text-muted">
            n={detail.length} items with this primary step (
            {
              PHASE_LABEL[
                STEPS.find((s) => s.code === selectedStep)?.metricPhase ??
                  "cross_cutting"
              ]
            }
            ).
          </p>
          {detail.length < minN ? (
            <p className="mb-3 text-muted">
              Insufficient data for breakdowns (fewer than {minN} items).
            </p>
          ) : null}
          <p className="mb-1 font-medium">
            Top themes (from the main classification)
          </p>
          <p className="mb-3 text-muted">
            {topThemes.length === 0
              ? "none"
              : topThemes
                  .map(([c, n]) => `${c} ${label.get(c)}: ${n}`)
                  .join(" · ")}
          </p>
          <ul className="space-y-2">
            {quotes.map((q) => (
              <li
                key={q.itemId}
                className="rounded-2xl border border-line bg-surface-2 p-3"
              >
                <blockquote>&ldquo;{q.evidenceQuote}&rdquo;</blockquote>
                <p className="mt-1 text-xs text-muted">
                  {q.source} · {ratingBand(q.rating)} · item{" "}
                  {q.itemId.slice(0, 8)}
                </p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <CrossTabTable
        label={label}
        title="Step × Source (counts of items by primary step)"
        tab={bySource}
      />
      <CrossTabTable label={label} title="Step × Rating band" tab={byBand} />
      <CrossTabTable
        label={label}
        title="Step × Theme heatmap (darker = more items)"
        tab={byTheme}
        heat
      />
      <CrossTabTable
        label={label}
        title="Step × Returners vs non-returners (no rebooking signal excluded)"
        tab={byRepeat}
      />
    </>
  );
}
