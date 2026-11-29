export type EvidenceItem = {
  label: string;
  itemId: string;
  source: string;
  publicUrl: string | null;
  quote: string;
};

export type AskResponse = {
  answer: string;
  sufficient: boolean;
  evidence: EvidenceItem[];
  themes: { code: string; label: string; count: number }[];
  limitations?: string;
  confidence?: "low" | "medium";
  composedByCode?: boolean;
};

export type ClassifyResponse = {
  classification: {
    category: string;
    repeat_signal: string;
    journey_stage: string;
    sentiment: number;
    confidence: number;
    evidence_quote: string;
    evidence_quote_en: string | null;
    reasoning: string;
    alternatives_used: string[];
    unmet_need: string | null;
  };
  firedThemes: { code: string; label: string }[];
  note: string;
};

const chip =
  "rounded-full border border-line bg-surface-2 px-3 py-1 text-xs text-muted";
const card = "mt-6 space-y-4 rounded-3xl border border-line bg-surface p-6";

export function AnswerCard({ data }: { data: AskResponse }) {
  const total = data.evidence.length;
  return (
    <article className={card} aria-label="Answer">
      <p className="whitespace-pre-wrap text-base text-text">{data.answer}</p>
      {data.themes.length > 0 ? (
        <div>
          <p className="mb-2 text-xs text-muted">
            Themes among the {total} matching posts (counted by code)
          </p>
          <div className="flex flex-wrap gap-2">
            {data.themes.slice(0, 6).map((t) => (
              <span key={t.code} className={chip}>
                {t.code} {t.label}: {t.count} of {total}
              </span>
            ))}
          </div>
        </div>
      ) : null}
      {data.evidence.length > 0 ? (
        <ul className="space-y-3">
          {data.evidence.slice(0, 5).map((e) => (
            <li
              key={e.itemId}
              className="rounded-2xl border border-line bg-surface-2 p-4 text-sm"
            >
              <blockquote className="text-text">
                &ldquo;{e.quote}&rdquo;
              </blockquote>
              <p className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted">
                <span className={chip}>{e.label}</span>
                <span className={chip}>{e.source}</span>
                <span className={chip}>item {e.itemId.slice(0, 8)}</span>
                {e.publicUrl ? (
                  <a
                    href={e.publicUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-accent-text underline"
                  >
                    source link
                  </a>
                ) : null}
              </p>
            </li>
          ))}
        </ul>
      ) : null}
      <p className="text-xs text-muted">
        {data.confidence ? `Confidence: ${data.confidence}. ` : ""}
        {data.limitations ?? ""}
      </p>
    </article>
  );
}

export function ClassifyCard({ data }: { data: ClassifyResponse }) {
  const c = data.classification;
  return (
    <article className={card} aria-label="Classification result">
      <div className="flex flex-wrap gap-2">
        {data.firedThemes.map((t) => (
          <span
            key={t.code}
            className="rounded-full bg-accent-strong px-3 py-1 text-xs text-white"
          >
            {t.code} {t.label}
          </span>
        ))}
      </div>
      <dl className="grid gap-2 text-sm sm:grid-cols-2">
        {[
          ["Category", c.category],
          ["Repeat signal", c.repeat_signal],
          ["Journey stage", c.journey_stage],
          ["Sentiment (-2 to 2)", String(c.sentiment)],
          ["Model confidence (1-5)", String(c.confidence)],
          ["Alternatives mentioned", c.alternatives_used.join(", ")],
        ].map(([k, v]) => (
          <div key={k}>
            <dt className="text-xs text-muted">{k}</dt>
            <dd className="text-text">{v}</dd>
          </div>
        ))}
      </dl>
      <blockquote className="rounded-2xl border border-line bg-surface-2 p-4 text-sm">
        &ldquo;{c.evidence_quote}&rdquo;
      </blockquote>
      <p className="text-sm text-muted">{c.reasoning}</p>
      <p className="text-xs text-muted">{data.note}</p>
    </article>
  );
}
