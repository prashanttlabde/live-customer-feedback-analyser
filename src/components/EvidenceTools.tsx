"use client";

import { useState } from "react";

type Props = {
  categories: string[];
  signals: string[];
  tokenRequired: boolean;
};
const field =
  "w-full rounded-xl border border-line bg-surface-2 px-3 py-2 text-sm text-text";

export function EvidenceTools({ categories, signals, tokenRequired }: Props) {
  const [token, setToken] = useState("");
  const [status, setStatus] = useState<string | null>(null);

  const headers = (): Record<string, string> => ({
    "content-type": "application/json",
    ...(token ? { "x-admin-token": token } : {}),
  });

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const themes = String(form.get("themes") ?? "")
      .split(",")
      .map((t) => t.trim().toUpperCase())
      .filter(Boolean);
    const corrected: Record<string, unknown> = {};
    if (form.get("category")) corrected.category = form.get("category");
    if (form.get("repeat_signal"))
      corrected.repeat_signal = form.get("repeat_signal");
    if (themes.length > 0) corrected.themes = themes;
    const res = await fetch("/api/admin/correction-add", {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({
        itemId: form.get("itemId"),
        correctedOutput: corrected,
        reason: form.get("reason"),
      }),
    });
    const json = (await res.json().catch(() => ({}))) as { error?: string };
    setStatus(
      res.ok
        ? "Correction recorded."
        : (json.error ?? `Failed (${res.status})`),
    );
    if (res.ok) event.currentTarget.reset();
  }

  async function download() {
    const res = await fetch("/api/admin/evidence-export", {
      method: "POST",
      headers: headers(),
      body: "{}",
    });
    if (!res.ok) {
      setStatus(`Export failed (${res.status})`);
      return;
    }
    const url = URL.createObjectURL(
      new Blob([await res.text()], { type: "text/markdown" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "evidence-log.md";
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <section className="mt-10 space-y-6 border-t border-line pt-6">
      <h2 className="text-lg font-medium">
        Corrections log and Evidence export
      </h2>
      {tokenRequired ? (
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
      <form
        onSubmit={submit}
        className="space-y-3 rounded-3xl border border-line bg-surface p-5"
      >
        <p className="text-sm text-muted">
          Record a place where you rejected or corrected the engine&apos;s
          output. Leave a field blank to keep the engine&apos;s value.
        </p>
        <input
          name="itemId"
          required
          placeholder="Item id (full UUID)"
          className={field}
        />
        <div className="grid gap-3 sm:grid-cols-3">
          <select
            name="category"
            aria-label="Corrected category"
            className={field}
            defaultValue=""
          >
            <option value="">Category: unchanged</option>
            {categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <select
            name="repeat_signal"
            aria-label="Corrected repeat signal"
            className={field}
            defaultValue=""
          >
            <option value="">Repeat signal: unchanged</option>
            {signals.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <input
            name="themes"
            placeholder="Themes, e.g. T03,T09"
            className={field}
          />
        </div>
        <textarea
          name="reason"
          required
          rows={2}
          placeholder="Why was the engine wrong?"
          className={field}
        />
        <button
          type="submit"
          className="rounded-full bg-accent-strong px-5 py-2 text-sm font-medium text-white"
        >
          Add correction
        </button>
      </form>
      <button
        type="button"
        onClick={download}
        className="rounded-full border border-line px-5 py-2 text-sm hover:bg-surface-2"
      >
        Download Evidence Log (Markdown)
      </button>
      {status ? (
        <p role="status" className="text-sm text-muted">
          {status}
        </p>
      ) : null}
    </section>
  );
}
