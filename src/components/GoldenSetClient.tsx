"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type Row = { itemId: string; text: string; source: string; submitted: boolean };
type Theme = { code: string; label: string };
type Diff = {
  itemId: string;
  field: string;
  admin: string;
  ai: string;
  note: string | null;
};

type Props = {
  stage: "empty" | "labelling" | "ready" | "revealed";
  rows: Row[];
  themes: Theme[];
  categories: string[];
  signals: string[];
  tokenRequired: boolean;
  summary: Record<string, number | null> | null;
  diffs: Diff[];
};

const pct = (v: number | null | undefined) =>
  v === null || v === undefined ? "n/a" : `${(v * 100).toFixed(0)}%`;
const field =
  "rounded-xl border border-line bg-surface-2 px-3 py-2 text-sm text-text";

export function GoldenSetClient(props: Props) {
  const router = useRouter();
  const [token, setToken] = useState("");
  const [message, setMessage] = useState<string | null>(null);

  async function call(action: string, body: unknown): Promise<boolean> {
    const res = await fetch(`/api/admin/${action}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(token ? { "x-admin-token": token } : {}),
      },
      body: JSON.stringify(body),
    });
    const json = (await res.json().catch(() => ({}))) as { error?: string };
    setMessage(res.ok ? null : (json.error ?? `Failed (${res.status})`));
    if (res.ok) router.refresh();
    return res.ok;
  }

  return (
    <div className="space-y-6">
      {props.tokenRequired ? (
        <label className="block text-sm">
          <span className="mb-1 block text-muted">Admin token</span>
          <input
            type="password"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            className={field}
            autoComplete="off"
          />
        </label>
      ) : null}
      {message ? (
        <p
          role="alert"
          className="rounded-xl border border-line bg-surface p-3 text-sm text-danger-text"
        >
          {message}
        </p>
      ) : null}

      {props.stage === "empty" ? (
        <button
          type="button"
          onClick={() => call("golden-generate", {})}
          className="rounded-full bg-accent-strong px-5 py-2 text-sm font-medium text-white"
        >
          Generate the 20-item golden set
        </button>
      ) : null}

      {props.stage === "labelling" || props.stage === "ready" ? (
        <>
          <p className="text-sm text-muted">
            Label each item yourself. The engine&apos;s answers stay hidden
            until all {props.rows.length} are submitted.{" "}
            {props.rows.filter((r) => r.submitted).length} of{" "}
            {props.rows.length} done.
          </p>
          {props.rows.map((row, i) => (
            <LabelCard
              key={row.itemId}
              index={i + 1}
              row={row}
              props={props}
              onSave={(labels) =>
                call("golden-label", { itemId: row.itemId, ...labels })
              }
            />
          ))}
          {props.stage === "ready" ? (
            <button
              type="button"
              onClick={() => call("golden-reveal", {})}
              className="rounded-full bg-accent-strong px-5 py-2 text-sm font-medium text-white"
            >
              Reveal and compare
            </button>
          ) : null}
        </>
      ) : null}

      {props.stage === "revealed" && props.summary ? (
        <section className="space-y-4">
          <h2 className="text-lg font-medium">Agreement with the engine</h2>
          <ul className="space-y-1 text-sm">
            <li>Category (exact): {pct(props.summary.category)}</li>
            <li>Repeat signal (exact): {pct(props.summary.repeat_signal)}</li>
            <li>Top theme (exact): {pct(props.summary.top_theme)}</li>
            <li>
              Theme set overlap (mean Jaccard):{" "}
              {pct(props.summary.themes_overlap)}
            </li>
          </ul>
          <h3 className="font-medium">
            Disagreements: write why the engine failed
          </h3>
          {props.diffs.length === 0 ? (
            <p className="text-sm text-muted">No disagreements.</p>
          ) : null}
          {props.diffs.map((d) => (
            <NoteRow
              key={`${d.itemId}-${d.field}`}
              diff={d}
              onSave={(note) => call("golden-note", { itemId: d.itemId, note })}
            />
          ))}
        </section>
      ) : null}
    </div>
  );
}

function LabelCard({
  index,
  row,
  props,
  onSave,
}: {
  index: number;
  row: Row;
  props: Props;
  onSave: (labels: {
    category: string;
    repeat_signal: string;
    themes: string[];
  }) => Promise<boolean>;
}) {
  const [category, setCategory] = useState("unknown");
  const [signal, setSignal] = useState("unclear");
  const [themes, setThemes] = useState<string[]>([]);
  const toggle = (code: string) =>
    setThemes((t) =>
      t.includes(code)
        ? t.filter((x) => x !== code)
        : t.length < 3
          ? [...t, code]
          : t,
    );
  return (
    <article className="space-y-3 rounded-3xl border border-line bg-surface p-5">
      <p className="text-xs text-muted">
        Item {index} · {row.source} {row.submitted ? "· submitted" : ""}
      </p>
      <p className="whitespace-pre-wrap text-sm">{row.text}</p>
      <div className="flex flex-wrap gap-3">
        <label className="text-sm">
          <span className="mb-1 block text-muted">Category</span>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className={field}
          >
            {props.categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          <span className="mb-1 block text-muted">Repeat signal</span>
          <select
            value={signal}
            onChange={(e) => setSignal(e.target.value)}
            className={field}
          >
            {props.signals.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
      </div>
      <fieldset>
        <legend className="mb-1 text-sm text-muted">
          Themes (pick 1 to 3, most important first)
        </legend>
        <div className="flex flex-wrap gap-2">
          {props.themes.map((t) => (
            <button
              type="button"
              key={t.code}
              aria-pressed={themes.includes(t.code)}
              onClick={() => toggle(t.code)}
              className={`rounded-full border px-3 py-1 text-xs ${themes.includes(t.code) ? "border-accent bg-accent-strong text-white" : "border-line text-muted"}`}
            >
              {t.code} {t.label}
              {themes.includes(t.code)
                ? ` (${themes.indexOf(t.code) + 1})`
                : ""}
            </button>
          ))}
        </div>
      </fieldset>
      <button
        type="button"
        onClick={() => onSave({ category, repeat_signal: signal, themes })}
        className="rounded-full border border-line px-4 py-1.5 text-sm hover:bg-surface-2"
      >
        {row.submitted ? "Update label" : "Submit label"}
      </button>
    </article>
  );
}

function NoteRow({
  diff,
  onSave,
}: {
  diff: Diff;
  onSave: (note: string) => Promise<boolean>;
}) {
  const [note, setNote] = useState(diff.note ?? "");
  return (
    <div className="space-y-2 rounded-2xl border border-line bg-surface p-4 text-sm">
      <p>
        Item {diff.itemId.slice(0, 8)} · {diff.field}: you said{" "}
        <strong>{diff.admin}</strong>, engine said <strong>{diff.ai}</strong>
      </p>
      <textarea
        value={note}
        onChange={(e) => setNote(e.target.value)}
        rows={2}
        className={`${field} w-full`}
        placeholder="Why did the engine fail here?"
      />
      <button
        type="button"
        onClick={() => onSave(note)}
        className="rounded-full border border-line px-4 py-1.5 hover:bg-surface-2"
      >
        Save note
      </button>
    </div>
  );
}
