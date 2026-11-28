type Kind = "loading" | "empty" | "error";

const COPY: Record<Kind, { title: string; body: string }> = {
  loading: { title: "Loading", body: "Fetching the latest approved run." },
  empty: {
    title: "No approved run yet",
    body: "Results appear here after the admin approves and publishes a run.",
  },
  error: {
    title: "Something went wrong",
    body: "This view could not be loaded. Try again in a moment.",
  },
};

export function StateBlock({
  kind,
  title,
  body,
}: {
  kind: Kind;
  title?: string;
  body?: string;
}) {
  const copy = COPY[kind];
  return (
    <div
      role={kind === "error" ? "alert" : "status"}
      className="rounded-3xl border border-line bg-surface p-8 text-center"
    >
      <p
        className={`text-lg font-medium ${kind === "error" ? "text-danger-text" : "text-text"}`}
      >
        {title ?? copy.title}
      </p>
      <p className="mt-2 text-muted">{body ?? copy.body}</p>
    </div>
  );
}
