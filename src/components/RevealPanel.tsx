"use client";

import { useState } from "react";

export type RevealItemView = {
  itemId: string;
  source: string;
  text: string;
  fields: string[];
  human: { category: string; repeat_signal: string; themes: string[] };
  engine: {
    category: string;
    repeat_signal: string;
    themes: string[];
    reasoning: string;
    evidenceQuote: string;
  };
  note: {
    failureType: string;
    note: string;
    aiDraft: string | null;
    draftedBy: string;
    status: string;
  } | null;
  suggested: { failureType: string; note: string } | null;
  confirmed: boolean;
};

type Call = (action: string, body: unknown) => Promise<boolean>;

const pct = (v: number | null | undefined) =>
  v === null || v === undefined ? "n/a" : `${(v * 100).toFixed(0)}%`;
const chip = "rounded-full border border-line bg-surface-2 px-3 py-1 text-xs";
const area =
  "w-full rounded-xl border border-line bg-surface-2 px-3 py-2 text-sm text-text";

function ItemCard({
  item,
  call,
  onText,
}: {
  item: RevealItemView;
  call: Call;
  onText: (id: string, text: string) => void;
}) {
  const [text, setText] = useState(item.note?.note ?? "");
  const rows: { key: string; label: string; human: string; engine: string }[] =
    [
      {
        key: "category",
        label: "Category",
        human: item.human.category,
        engine: item.engine.category,
      },
      {
        key: "repeat_signal",
        label: "Repeat signal",
        human: item.human.repeat_signal,
        engine: item.engine.repeat_signal,
      },
      {
        key: "top_theme",
        label: "Top theme",
        human: item.human.themes[0] ?? "none",
        engine: item.engine.themes[0] ?? "none",
      },
      {
        key: "themes_overlap",
        label: "Theme set",
        human: item.human.themes.join(", "),
        engine: item.engine.themes.join(", "),
      },
    ];
  const status = item.note?.status ?? "no note";
  return (
    <article
      className="space-y-3 rounded-3xl border border-line bg-surface p-5 text-sm"
      aria-label={`Item ${item.itemId.slice(0, 8)}`}
    >
      <p className="text-xs text-muted">
        Item {item.itemId.slice(0, 8)} · {item.source} · differs on{" "}
        {item.fields.join(", ")}
      </p>
      <p className="whitespace-pre-wrap">{item.text}</p>
      <table className="w-full text-left">
        <caption className="sr-only">
          Your labels beside the engine&apos;s labels
        </caption>
        <thead className="text-muted">
          <tr>
            <th scope="col" className="py-1">
              Field
            </th>
            <th scope="col">Your label</th>
            <th scope="col">Engine</th>
            <th scope="col">Match</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const mismatch = item.fields.includes(r.key);
            return (
              <tr key={r.key} className="border-t border-line">
                <th scope="row" className="py-1 font-normal">
                  {r.label}
                </th>
                <td>{r.human}</td>
                <td>{r.engine}</td>
                <td className={mismatch ? "text-danger-text" : "text-ok-text"}>
                  {mismatch ? "Mismatch" : "Match"}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <div className="rounded-2xl border border-line bg-surface-2 p-3">
        <p className="text-xs text-muted">Engine reasoning</p>
        <p>{item.engine.reasoning}</p>
        <p className="mt-2 text-xs text-muted">Engine evidence quote</p>
        <p>&ldquo;{item.engine.evidenceQuote}&rdquo;</p>
      </div>
      <div>
        <div className="mb-1 flex flex-wrap items-center gap-2">
          <label htmlFor={`note-${item.itemId}`} className="text-xs text-muted">
            Failure note (optional)
          </label>
          {item.note?.draftedBy === "ai" ? (
            <span className={chip}>AI-drafted</span>
          ) : null}
          {item.note ? (
            <span className={chip}>type: {item.note.failureType}</span>
          ) : null}
          <span className={chip}>status: {status}</span>
        </div>
        <textarea
          id={`note-${item.itemId}`}
          rows={3}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            onText(item.itemId, e.target.value);
          }}
          className={area}
          placeholder="Why did the engine differ? (optional)"
        />
        <button
          type="button"
          disabled={text.trim().length < 3}
          onClick={() =>
            call("golden-note-accept", { itemId: item.itemId, note: text })
          }
          className="mt-2 rounded-full border border-line px-4 py-1.5 hover:bg-surface-2 disabled:opacity-40"
        >
          {item.note?.status === "accepted" || item.note?.status === "edited"
            ? "Re-accept"
            : "Accept"}
        </button>
      </div>
    </article>
  );
}

export function RevealPanel({
  summary,
  items,
  call,
}: {
  summary: Record<string, number | null>;
  items: RevealItemView[];
  call: Call;
}) {
  const [texts, setTexts] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      items.filter((i) => i.note).map((i) => [i.itemId, i.note?.note ?? ""]),
    ),
  );
  const [progress, setProgress] = useState<string | null>(null);
  const missing = items.filter((i) => !i.note).length;
  const pending = items.filter((i) => i.note?.status === "pending");
  const suggested = items.filter((i) => i.suggested);
  const confirmedLog = items.filter((i) => i.confirmed);

  async function draftAll() {
    let remaining = missing;
    while (remaining > 0) {
      setProgress(`Drafting notes… ${remaining} item(s) left`);
      const res = await fetch("/api/admin/golden-draft", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ limit: 3 }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        remaining?: number;
        error?: string;
      };
      if (!res.ok || json.remaining === undefined) {
        setProgress(
          json.error ??
            `Drafting failed (${res.status}). Try again in a minute.`,
        );
        return;
      }
      remaining = json.remaining;
    }
    setProgress(null);
    window.location.reload();
  }

  return (
    <section className="space-y-6">
      <div>
        <h2 className="mb-2 text-lg font-medium">Agreement with the engine</h2>
        <ul className="space-y-1 text-sm">
          <li>Category (exact): {pct(summary.category)}</li>
          <li>Repeat signal (exact): {pct(summary.repeat_signal)}</li>
          <li>Top theme (exact): {pct(summary.top_theme)}</li>
          <li>
            Theme set overlap (mean Jaccard): {pct(summary.themes_overlap)}
          </li>
        </ul>
        <p className="mt-2 text-xs text-muted">
          Notes are optional. Approve and Publish depends only on all 20 items
          being labelled and agreement being computed.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={draftAll}
          disabled={
            missing === 0 ||
            (progress !== null && progress.startsWith("Drafting"))
          }
          className="rounded-full bg-accent-strong px-5 py-2 text-sm font-medium text-white disabled:opacity-40"
        >
          {missing === 0
            ? "All notes drafted"
            : `Draft ${missing} note(s) with AI`}
        </button>
        <button
          type="button"
          disabled={pending.length === 0}
          onClick={() =>
            call("golden-accept-all", {
              notes: pending.map((i) => ({
                itemId: i.itemId,
                note: texts[i.itemId] ?? i.note?.note ?? "",
              })),
            })
          }
          className="rounded-full border border-line px-5 py-2 text-sm hover:bg-surface-2 disabled:opacity-40"
        >
          Accept all ({pending.length})
        </button>
        {progress ? (
          <p role="status" className="text-sm text-muted">
            {progress}
          </p>
        ) : null}
      </div>
      <p className="text-xs text-muted">
        Drafts are never accepted automatically: click Accept on an item, or
        Accept all, after reading them.
      </p>

      {suggested.length > 0 ? (
        <section
          aria-labelledby="suggested"
          className="rounded-3xl border border-line bg-surface p-5"
        >
          <h3 id="suggested" className="mb-1 font-medium">
            Suggested corrections (the most instructive mismatches)
          </h3>
          <p className="mb-3 text-xs text-muted">
            Confirm moves an item into the corrections log with the note as its
            reason. Nothing is confirmed automatically.
          </p>
          <ul className="space-y-3">
            {suggested.map((i) => (
              <li
                key={i.itemId}
                className="rounded-2xl border border-line bg-surface-2 p-3 text-sm"
              >
                <p className="text-xs text-muted">
                  Item {i.itemId.slice(0, 8)} ·{" "}
                  {i.suggested?.failureType ?? i.note?.failureType}
                </p>
                <p className="mt-1">{i.suggested?.note}</p>
                {i.confirmed ? (
                  <p className="mt-2 text-ok-text">
                    Confirmed: in the corrections log.
                  </p>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      call("correction-confirm", { itemId: i.itemId })
                    }
                    className="mt-2 rounded-full bg-accent-strong px-4 py-1.5 font-medium text-white"
                  >
                    Confirm correction
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {confirmedLog.length > 0 ? (
        <section
          aria-labelledby="corrections-log"
          className="rounded-3xl border border-line bg-surface p-5"
        >
          <h3 id="corrections-log" className="mb-1 font-medium">
            Corrections log ({confirmedLog.length})
          </h3>
          <p className="mb-3 text-xs text-muted">
            Everything below appears in the Evidence Log. The brief asks for 2
            to 3 well-explained corrections: remove any you do not want to keep.
          </p>
          <ul className="space-y-2">
            {confirmedLog.map((i) => (
              <li
                key={i.itemId}
                className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-line bg-surface-2 p-3 text-sm"
              >
                <span className="min-w-0 flex-1">
                  <span className="text-xs text-muted">
                    Item {i.itemId.slice(0, 8)} ·{" "}
                    {i.note?.failureType ?? "no note"}
                  </span>
                  <span className="mt-1 block">
                    {i.note?.note ?? "(no reason)"}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() =>
                    call("correction-remove", { itemId: i.itemId })
                  }
                  className="rounded-full border border-line px-4 py-1.5 hover:bg-surface"
                >
                  Remove from log
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <h3 className="font-medium">Mismatches by item ({items.length})</h3>
      {items.length === 0 ? (
        <p className="text-sm text-muted">
          No mismatches: every label agreed with the engine.
        </p>
      ) : null}
      {items.map((item) => (
        <ItemCard
          key={`${item.itemId}-${item.note?.status ?? ""}-${item.note?.note ?? ""}`}
          item={item}
          call={call}
          onText={(id, t) => setTexts((s) => ({ ...s, [id]: t }))}
        />
      ))}
    </section>
  );
}
