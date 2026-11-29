"use client";

import { useState } from "react";
import { QUESTIONS } from "@/lib/nav";
import {
  AnswerCard,
  ClassifyCard,
  type AskResponse,
  type ClassifyResponse,
} from "./AnswerCard";
import { CloseIcon, PlusIcon, QuestionIcon, SendIcon } from "./icons";

type Mode = "ask" | "classify";
type Result =
  | { kind: "ask"; data: AskResponse }
  | { kind: "classify"; data: ClassifyResponse }
  | { kind: "error"; message: string };

const PLACEHOLDER: Record<Mode, string> = {
  ask: "Ask the data about repeat bookings…",
  classify: "Paste a public review or comment (max 1,000 characters)…",
};
const MAX_CLASSIFY_CHARS = 1000;
const MAX_ASK_CHARS = 300;
const ROWS_PER_PAGE = 3;

export function Composer() {
  const [mode, setMode] = useState<Mode>("ask");
  const [text, setText] = useState("");
  const [page, setPage] = useState(0);
  const [firstDismissed, setFirstDismissed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);

  const pageCount = Math.ceil(QUESTIONS.length / ROWS_PER_PAGE);
  const start = page * ROWS_PER_PAGE;
  const visible = QUESTIONS.slice(start, start + ROWS_PER_PAGE).map((q, i) => ({
    q,
    index: start + i,
  }));
  const limit = mode === "classify" ? MAX_CLASSIFY_CHARS : MAX_ASK_CHARS;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const value = text.trim();
    if (!value || busy) return;
    setBusy(true);
    setResult(null);
    try {
      const res = await fetch(mode === "ask" ? "/api/ask" : "/api/classify", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(
          mode === "ask" ? { question: value } : { text: value },
        ),
      });
      const json = (await res.json().catch(() => ({}))) as Record<
        string,
        unknown
      >;
      if (!res.ok) {
        setResult({
          kind: "error",
          message: String(
            json.message ?? json.error ?? `Request failed (${res.status})`,
          ),
        });
      } else {
        setResult(
          mode === "ask"
            ? { kind: "ask", data: json as unknown as AskResponse }
            : { kind: "classify", data: json as unknown as ClassifyResponse },
        );
      }
    } catch {
      setResult({
        kind: "error",
        message: "Could not reach the server. Please try again.",
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-label="Ask or classify" className="mx-auto w-full max-w-3xl">
      <form onSubmit={submit}>
        <div className="flex items-center gap-2 rounded-full bg-surface-2 px-3 py-2 ring-1 ring-line focus-within:ring-2 focus-within:ring-accent-text">
          <button
            type="button"
            onClick={() => {
              setText("");
              setResult(null);
            }}
            aria-label="New question"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-muted hover:text-text"
          >
            <PlusIcon />
          </button>
          <label htmlFor="composer-input" className="sr-only">
            {mode === "ask" ? "Question" : "Text to classify"}
          </label>
          <input
            id="composer-input"
            value={text}
            maxLength={limit}
            onChange={(e) => setText(e.target.value)}
            placeholder={PLACEHOLDER[mode]}
            autoComplete="off"
            className="h-12 min-w-0 flex-1 bg-transparent text-base text-text placeholder:text-muted focus:outline-none"
          />
          <button
            type="submit"
            aria-label={mode === "ask" ? "Ask" : "Classify"}
            disabled={busy || text.trim().length === 0}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent-strong text-white disabled:opacity-40"
          >
            <SendIcon />
          </button>
        </div>
        <div className="mt-2 flex items-center justify-between px-2 text-xs text-muted">
          <span>
            {mode === "classify"
              ? "Do not paste personal information. Nothing you paste is saved."
              : "Answers come only from approved, stored data."}
          </span>
          {mode === "classify" ? (
            <span>
              {text.length}/{MAX_CLASSIFY_CHARS}
            </span>
          ) : null}
        </div>
      </form>

      <div
        role="radiogroup"
        aria-label="Mode"
        className="mx-auto mt-4 flex w-fit rounded-full bg-surface-2 p-1 ring-1 ring-line"
      >
        {(["ask", "classify"] as const).map((m) => (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={mode === m}
            onClick={() => {
              setMode(m);
              setResult(null);
            }}
            className={`rounded-full px-5 py-1.5 text-sm ${mode === m ? "bg-accent-strong text-white" : "text-muted hover:text-text"}`}
          >
            {m === "ask" ? "Ask" : "Classify"}
          </button>
        ))}
      </div>

      {busy ? (
        <p role="status" className="mt-6 text-center text-sm text-muted">
          Working…
        </p>
      ) : null}
      {result?.kind === "error" ? (
        <p
          role="alert"
          className="mt-6 rounded-3xl border border-line bg-surface p-5 text-sm text-danger-text"
        >
          {result.message}
        </p>
      ) : null}
      {result?.kind === "ask" ? <AnswerCard data={result.data} /> : null}
      {result?.kind === "classify" ? <ClassifyCard data={result.data} /> : null}

      <ul className="mt-6 space-y-1">
        {visible.map(({ q, index }) => {
          if (index === 0 && firstDismissed) return null;
          return (
            <li key={q} className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  setMode("ask");
                  setText(q);
                  setResult(null);
                }}
                className="flex min-w-0 flex-1 items-start gap-3 rounded-2xl px-3 py-3 text-left text-sm text-text hover:bg-surface-2"
              >
                <QuestionIcon className="mt-0.5 shrink-0 text-accent-text" />
                <span>
                  <span className="text-muted">Q{index + 1}. </span>
                  {q}
                </span>
              </button>
              {index === 0 ? (
                <button
                  type="button"
                  onClick={() => setFirstDismissed(true)}
                  aria-label="Dismiss suggestion"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-muted hover:text-text"
                >
                  <CloseIcon />
                </button>
              ) : null}
            </li>
          );
        })}
      </ul>
      <div className="mt-2 text-center">
        <button
          type="button"
          onClick={() => setPage((p) => (p + 1) % pageCount)}
          className="rounded-full px-4 py-2 text-sm text-accent-text hover:bg-surface-2"
        >
          More questions
        </button>
      </div>
    </section>
  );
}
