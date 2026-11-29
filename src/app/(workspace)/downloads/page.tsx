import { PageHeader } from "@/components/PageHeader";
import { StateBlock } from "@/components/StateBlock";
import { DownloadIcon } from "@/components/icons";
import { loadJourney } from "@/journey/load";
import { getRunSummary } from "@/lib/site-data";

const FILES: {
  title: string;
  description: string;
  formats: string[];
  name: string;
}[] = [
  {
    title: "Collected items",
    name: "items",
    formats: ["csv", "json"],
    description:
      "Every collected item with source, date, rating and a quote of at most 20 words. Full text only for sources where it is allowed.",
  },
  {
    title: "Classifications",
    name: "classifications",
    formats: ["csv", "json"],
    description:
      "The engine's structured labels for each analysed customer item.",
  },
  {
    title: "Theme summary",
    name: "themes",
    formats: ["csv", "json"],
    description:
      "Counts, shares and 95% intervals per theme, computed by code.",
  },
  {
    title: "Opportunity ranking",
    name: "ranking",
    formats: ["csv", "json"],
    description:
      "Ranked opportunity areas with the scoring rule and its parameters; out-of-bounds themes listed separately.",
  },
  {
    title: "Golden set results and corrections",
    name: "evidence",
    formats: ["json"],
    description:
      "Agreement between hand labels and the engine, and places where AI output was corrected.",
  },
  {
    title: "Answers to Q1-Q8",
    name: "answers",
    formats: ["csv", "json"],
    description:
      "The eight answers with their numbers, verbatim quotes, confidence and limitations.",
  },
];

export default async function DownloadsPage() {
  const s = await getRunSummary();
  const journey = await loadJourney();
  return (
    <>
      <PageHeader
        title="Download data"
        subtitle="Files for the latest approved run. No personal information and no demo data. Third-party text is included only where a source allows it."
      />
      {!s.run ? (
        <StateBlock
          kind="empty"
          title="Nothing to download yet"
          body="Downloads appear after the admin approves and publishes a run."
        />
      ) : (
        <>
          <section
            aria-label="Run stamp"
            className="mb-6 rounded-3xl border border-line bg-surface p-5 text-sm text-muted"
          >
            <p className="mb-1 font-medium text-text">Run stamp</p>
            <p>
              Run {s.run.id.slice(0, 8)} · {s.run.status} · prompt{" "}
              {s.run.promptVersion} · themes {s.run.themesVersion} · model{" "}
              {s.run.model}
            </p>
            <p className="mt-2 flex gap-4">
              <a
                className="text-accent-text underline"
                href="/api/downloads/stamp.json"
              >
                stamp.json
              </a>
              <a
                className="text-accent-text underline"
                href="/api/downloads/dictionary.md"
              >
                Data dictionary
              </a>
            </p>
          </section>
          <ul className="grid gap-4 md:grid-cols-2">
            {FILES.map((f) => (
              <li
                key={f.name}
                className="flex flex-col justify-between rounded-3xl border border-line bg-surface p-5"
              >
                <div>
                  <h2 className="font-medium">{f.title}</h2>
                  <p className="mt-1 text-sm text-muted">{f.description}</p>
                </div>
                <div className="mt-4 flex gap-2">
                  {f.formats.map((fmt) => (
                    <a
                      key={fmt}
                      href={`/api/downloads/${f.name}.${fmt}`}
                      download
                      className="inline-flex items-center gap-2 rounded-full bg-accent-strong px-4 py-2 text-sm font-medium text-white"
                    >
                      <DownloadIcon className="h-4 w-4" />
                      {fmt.toUpperCase()}
                    </a>
                  ))}
                </div>
              </li>
            ))}
          </ul>
          {journey.run ? (
            <section
              aria-label="Journey downloads"
              className="mt-6 rounded-3xl border border-line bg-surface p-5"
            >
              <h2 className="font-medium">Journey downloads</h2>
              <p className="mt-1 text-sm text-muted">
                Tags, step summary, and Step by Source, Rating band, Theme and
                Returners tables for the journey module, with its own dictionary
                and stamp.
              </p>
              <p className="mt-3 flex flex-wrap gap-3 text-sm">
                {[
                  "tags",
                  "step_summary",
                  "step_source",
                  "step_band",
                  "step_theme",
                  "step_repeat",
                ].map((n) => (
                  <span key={n} className="inline-flex gap-1">
                    <a
                      className="text-accent-text underline"
                      href={`/api/journey-downloads/${n}.csv`}
                      download
                    >
                      {n}.csv
                    </a>
                    <a
                      className="text-accent-text underline"
                      href={`/api/journey-downloads/${n}.json`}
                      download
                    >
                      json
                    </a>
                  </span>
                ))}
                <a
                  className="text-accent-text underline"
                  href="/api/journey-downloads/dictionary.md"
                >
                  dictionary
                </a>
                <a
                  className="text-accent-text underline"
                  href="/api/journey-downloads/stamp.json"
                >
                  stamp
                </a>
              </p>
            </section>
          ) : null}
        </>
      )}
    </>
  );
}
