import { PageHeader } from "@/components/PageHeader";
import { StateBlock } from "@/components/StateBlock";
import { getRequestMode, VIEWER_NOTICE } from "@/lib/config";

const STEPS = [
  "Collect",
  "Clean",
  "Classify (AI)",
  "Discover themes (AI)",
  "Aggregate and score",
  "Synthesise (AI)",
  "Run checks",
];

const STATS = ["Items analysed", "Sources covered", "Top opportunity"];

export default async function OverviewPage() {
  const admin = (await getRequestMode()) === "admin";
  return (
    <>
      <PageHeader title="Overview" />
      <section
        aria-labelledby="run-heading"
        className="mb-6 rounded-3xl border border-line bg-surface p-6"
      >
        <h2 id="run-heading" className="text-lg font-medium">
          Run pipeline
        </h2>
        {admin ? (
          <p className="mt-2 text-muted">
            Run controls connect in a later stage. Step status chips below.
          </p>
        ) : (
          <p className="mt-2 text-muted">{VIEWER_NOTICE}</p>
        )}
        <ol className="mt-4 flex flex-wrap gap-2">
          {STEPS.map((step, i) => (
            <li
              key={step}
              className="rounded-full border border-line bg-surface-2 px-3 py-1 text-sm text-muted"
            >
              {i + 1}. {step}: not run
            </li>
          ))}
        </ol>
      </section>
      <section
        aria-label="Key numbers"
        className="mb-6 grid gap-4 sm:grid-cols-3"
      >
        {STATS.map((label) => (
          <div
            key={label}
            className="rounded-3xl border border-line bg-surface p-6"
          >
            <p className="text-sm text-muted">{label}</p>
            <p className="mt-2 text-3xl font-light">No data</p>
          </div>
        ))}
      </section>
      <h2 className="mb-3 text-lg font-medium">Top 3 opportunity areas</h2>
      <StateBlock kind="empty" />
    </>
  );
}
