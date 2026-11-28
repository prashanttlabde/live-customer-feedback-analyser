export function PageHeader({
  title,
  subtitle,
}: {
  title: string;
  subtitle?: string;
}) {
  return (
    <header className="mb-6">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold text-text">{title}</h1>
        <span className="rounded-full border border-line bg-surface-2 px-3 py-1 text-xs text-muted">
          Status: no approved run
        </span>
        <span className="rounded-full border border-line bg-surface-2 px-3 py-1 text-xs text-muted">
          Sources: none yet
        </span>
        <span className="rounded-full border border-line bg-surface-2 px-3 py-1 text-xs text-muted">
          Date range: none yet
        </span>
      </div>
      {subtitle ? (
        <p className="mt-2 max-w-3xl text-muted">{subtitle}</p>
      ) : null}
    </header>
  );
}
