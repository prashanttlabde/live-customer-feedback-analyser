import { Composer } from "@/components/Composer";
import { PageHeader } from "@/components/PageHeader";
import { PipelineButtons } from "@/components/PipelineButtons";
import { StateBlock } from "@/components/StateBlock";
import { getRequestMode, VIEWER_NOTICE } from "@/lib/config";
import {
  getPipelineSteps,
  getRunSummary,
  getTopOpportunities,
} from "@/lib/site-data";

const pct = (v: number | null) =>
  v === null ? "insufficient data" : `${(v * 100).toFixed(0)}%`;

const STATE_LABEL = {
  done: "done",
  ready: "ready",
  in_progress: "in progress",
  failed: "failed",
} as const;
const STATE_STYLE = {
  done: "text-ok-text",
  ready: "text-muted",
  in_progress: "text-accent-text",
  failed: "text-danger-text",
} as const;

export default async function OverviewPage() {
  const admin = (await getRequestMode()) === "admin";
  const [summary, top, steps] = await Promise.all([
    getRunSummary(),
    getTopOpportunities(3),
    getPipelineSteps(),
  ]);
  const share =
    summary.collected === 0 ? null : summary.analysed / summary.collected;

  return (
    <>
      <PageHeader title="Overview" />

      <section
        aria-label="Key numbers"
        className="mb-6 grid gap-4 sm:grid-cols-3"
      >
        <div className="rounded-3xl border border-line bg-surface p-6">
          <p className="text-sm text-muted">Items analysed</p>
          <p className="mt-2 text-3xl font-light">
            {summary.run ? summary.analysed : "No data"}
          </p>
          {summary.run ? (
            <p className="mt-1 text-xs text-muted">
              {share === null
                ? ""
                : `${(share * 100).toFixed(0)}% of ${summary.collected} collected`}
            </p>
          ) : null}
        </div>
        <div className="rounded-3xl border border-line bg-surface p-6">
          <p className="text-sm text-muted">Sources covered</p>
          <p className="mt-2 text-3xl font-light">
            {summary.run ? summary.sources.length : "No data"}
          </p>
        </div>
        <div className="rounded-3xl border border-line bg-surface p-6">
          <p className="text-sm text-muted">Top opportunity</p>
          <p className="mt-2 text-xl font-light">
            {top[0] ? top[0].label : "No data"}
          </p>
          {top[0] ? (
            <p className="mt-1 text-xs text-muted">
              score {top[0].score.toFixed(2)}
            </p>
          ) : null}
        </div>
      </section>

      <section aria-labelledby="top3" className="mb-10">
        <h2 id="top3" className="mb-3 text-lg font-medium">
          Top 3 opportunity areas
        </h2>
        {top.length === 0 ? (
          <StateBlock
            kind="empty"
            title="No ranking yet"
            body="The ranking appears after classification, aggregation and approval."
          />
        ) : (
          <div className="overflow-x-auto rounded-3xl border border-line bg-surface">
            <table className="w-full min-w-[640px] text-left text-sm">
              <caption className="sr-only">
                Top opportunity areas with prevalence, share by rating band and
                score
              </caption>
              <thead className="text-muted">
                <tr>
                  <th scope="col" className="p-4">
                    Theme
                  </th>
                  <th scope="col" className="p-4">
                    Prevalence (of analysed items)
                  </th>
                  <th scope="col" className="p-4">
                    Share by rating band
                  </th>
                  <th scope="col" className="p-4 text-right">
                    Score
                  </th>
                </tr>
              </thead>
              <tbody>
                {top.map((row) => (
                  <tr
                    key={row.theme}
                    className="border-t border-line align-top"
                  >
                    <th scope="row" className="p-4 font-medium text-text">
                      {row.theme} {row.label}
                    </th>
                    <td className="p-4">
                      <div className="flex items-center gap-3">
                        <div
                          className="h-2 w-32 overflow-hidden rounded-full bg-surface-2"
                          aria-hidden="true"
                        >
                          <div
                            className="h-full rounded-full bg-accent"
                            style={{
                              width: `${Math.min(100, row.prevalence * 100)}%`,
                            }}
                          />
                        </div>
                        <span>{pct(row.prevalence)}</span>
                      </div>
                    </td>
                    <td className="p-4 text-muted">
                      {row.bands.length === 0
                        ? "n/a"
                        : row.bands
                            .map((b) => `${b.band}: ${pct(b.share)} (n=${b.n})`)
                            .join(" · ")}
                    </td>
                    <td className="p-4 text-right text-text">
                      {row.score.toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="mb-10">
        <Composer />
      </div>

      <section
        aria-labelledby="run-heading"
        className="rounded-3xl border border-line bg-surface p-6"
      >
        <h2 id="run-heading" className="text-lg font-medium">
          Run pipeline
        </h2>
        {admin ? (
          <>
            <ol className="mt-4 flex flex-wrap gap-2">
              {steps.map((step, i) => (
                <li
                  key={step.name}
                  className="rounded-full border border-line bg-surface-2 px-3 py-1 text-sm"
                >
                  {i + 1}. {step.name}:{" "}
                  <span className={STATE_STYLE[step.state]}>
                    {STATE_LABEL[step.state]}
                  </span>
                  <span className="text-muted"> ({step.detail})</span>
                </li>
              ))}
            </ol>
            <PipelineButtons tokenRequired={Boolean(process.env.ADMIN_TOKEN)} />
          </>
        ) : (
          <p className="mt-2 text-muted">{VIEWER_NOTICE}</p>
        )}
      </section>
    </>
  );
}
