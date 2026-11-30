import { connection } from "next/server";
import { eq } from "drizzle-orm";
import { PageHeader } from "@/components/PageHeader";
import { StateBlock } from "@/components/StateBlock";
import { getDb } from "@/db/client";
import { answers } from "@/db/schema";
import { getAppMode } from "@/lib/config";
import { QUESTIONS } from "@/lib/nav";
import { getVisibleRun } from "@/lib/visible-run";

type Stat = {
  label: string;
  k: number;
  n: number;
  share: number | null;
  low: number | null;
  high: number | null;
};
type Quote = { itemId: string; source: string; quote: string };
type AnswerJson = {
  question: string;
  answer: string;
  stats: Stat[];
  extra: string[];
  quotes: Quote[];
  limitations: string[];
  confidence: string;
  relevantN: number;
  composedByCode: boolean;
};

const pct = (v: number | null) =>
  v === null ? "insufficient data" : `${(v * 100).toFixed(0)}%`;

export default async function AnswersPage() {
  // Never touch the database while Next prerenders at build time.
  await connection();
  const db = getDb();
  const run = await getVisibleRun(db, getAppMode());
  const rows = run
    ? await db.select().from(answers).where(eq(answers.runId, run.id))
    : [];
  const byNo = new Map(rows.map((r) => [r.questionNo, r]));
  return (
    <>
      <PageHeader
        title="Answers to Q1-Q8"
        subtitle="Each answer is written from numbers and verbatim quotes supplied by code. Open a card for the evidence."
      />
      {rows.length === 0 ? (
        <StateBlock
          kind="empty"
          title="No answers yet"
          body="Answers appear after synthesis and approval."
        />
      ) : null}
      <div className="space-y-3">
        {QUESTIONS.map((q, i) => {
          const row = byNo.get(i + 1);
          const a = row?.answerJson as AnswerJson | undefined;
          return (
            <details
              key={q}
              className="rounded-3xl border border-line bg-surface p-5"
            >
              <summary className="cursor-pointer text-base font-medium">
                Q{i + 1}. {q}
                <span className="ml-3 text-xs font-normal text-muted">
                  {a ? `confidence: ${a.confidence}` : "not yet answered"}
                  {row && row.status !== "approved" ? " · draft" : ""}
                </span>
              </summary>
              {a ? (
                <div className="mt-4 space-y-4 text-sm">
                  <p className="whitespace-pre-wrap text-base">{a.answer}</p>
                  {a.stats.length > 0 ? (
                    <table className="w-full text-left">
                      <caption className="sr-only">
                        Figures behind the answer
                      </caption>
                      <thead className="text-muted">
                        <tr>
                          <th scope="col" className="py-1">
                            Measure
                          </th>
                          <th scope="col">Items</th>
                          <th scope="col">Share (95% range)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {a.stats.map((s) => (
                          <tr key={s.label} className="border-t border-line">
                            <th scope="row" className="py-1 font-normal">
                              {s.label}
                            </th>
                            <td>
                              {s.share === null
                                ? `n=${s.n}`
                                : `${s.k} of ${s.n}`}
                            </td>
                            <td>
                              {s.share === null
                                ? "insufficient data"
                                : `${pct(s.share)} (${pct(s.low)} to ${pct(s.high)})`}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  ) : null}
                  {a.extra.length > 0 ? (
                    <ul className="list-inside list-disc text-muted">
                      {a.extra.map((e) => (
                        <li key={e}>{e}</li>
                      ))}
                    </ul>
                  ) : null}
                  <ul className="space-y-2">
                    {a.quotes.map((qt) => (
                      <li
                        key={qt.itemId}
                        className="rounded-2xl border border-line bg-surface-2 p-3"
                      >
                        <blockquote>&ldquo;{qt.quote}&rdquo;</blockquote>
                        <p className="mt-1 text-xs text-muted">
                          {qt.source} · item {qt.itemId.slice(0, 8)}
                        </p>
                      </li>
                    ))}
                  </ul>
                  <div className="text-xs text-muted">
                    <p className="mb-1 font-medium text-text">Limitations</p>
                    <ul className="list-inside list-disc">
                      {a.limitations.map((l) => (
                        <li key={l}>{l}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              ) : (
                <p className="mt-3 text-sm text-muted">
                  No answer has been generated for this question yet.
                </p>
              )}
            </details>
          );
        })}
      </div>
    </>
  );
}
