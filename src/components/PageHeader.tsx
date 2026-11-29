import { getRunSummary } from "@/lib/site-data";

const chip =
  "rounded-full border border-line bg-surface-2 px-3 py-1 text-xs text-muted";

/** Title plus live status, source and date-range chips for the visible run. */
export async function PageHeader({
  title,
  subtitle,
}: {
  title: string;
  subtitle?: string;
}) {
  const s = await getRunSummary();
  const status = !s.run
    ? "No run yet"
    : s.run.status === "approved"
      ? "Synced"
      : "Draft";
  const sources =
    s.sources.length === 0
      ? "Sources: none yet"
      : `Sources: ${s.sources.length}`;
  const range = s.dateRange.from
    ? `${s.dateRange.from} to ${s.dateRange.to}`
    : "Date range: none yet";
  return (
    <header className="mb-6">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold text-text">{title}</h1>
        <span className={chip}>Status: {status}</span>
        <span className={chip} title={s.sources.join("\n")}>
          {sources}
        </span>
        <span className={chip}>{range}</span>
      </div>
      {subtitle ? (
        <p className="mt-2 max-w-3xl text-muted">{subtitle}</p>
      ) : null}
    </header>
  );
}
