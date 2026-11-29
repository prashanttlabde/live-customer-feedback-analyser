"use client";

import { useState } from "react";

type Props = { sourceNames: string[]; tokenRequired: boolean };

export function ImportForm({ sourceNames, tokenRequired }: Props) {
  const [result, setResult] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setResult(null);
    const form = new FormData(event.currentTarget);
    const token = String(form.get("token") ?? "");
    form.delete("token");
    try {
      const res = await fetch("/api/admin/import", {
        method: "POST",
        body: form,
        headers: token ? { "x-admin-token": token } : {},
      });
      const body: unknown = await res.json();
      setResult(JSON.stringify(body, null, 2));
    } catch {
      setResult("Request failed. Is the admin server running?");
    } finally {
      setBusy(false);
    }
  }

  const field =
    "w-full rounded-xl border border-line bg-surface-2 px-3 py-2 text-sm text-text";

  return (
    <form
      onSubmit={submit}
      className="space-y-4 rounded-3xl border border-line bg-surface p-6"
    >
      <h2 className="text-lg font-medium">
        Import CSV, pasted text or a document
      </h2>
      <label className="block text-sm">
        <span className="mb-1 block text-muted">Source</span>
        <select name="source" required className={field}>
          {sourceNames.map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
      </label>
      <label className="block text-sm">
        <span className="mb-1 block text-muted">Kind</span>
        <select name="kind" className={field} defaultValue="csv">
          <option value="csv">
            CSV with a header row (text column required)
          </option>
          <option value="paste">Pasted posts separated by --- lines</option>
          <option value="doc">
            Public document, split by paragraph (company voice)
          </option>
        </select>
      </label>
      <label className="block text-sm">
        <span className="mb-1 block text-muted">File (up to 5 MB)</span>
        <input
          type="file"
          name="file"
          accept=".csv,.txt,.md"
          className={field}
        />
      </label>
      <label className="block text-sm">
        <span className="mb-1 block text-muted">or paste text</span>
        <textarea name="text" rows={6} className={field} />
      </label>
      <label className="block text-sm">
        <span className="mb-1 block text-muted">
          Market of this batch (optional)
        </span>
        <select name="market" defaultValue="" className={field}>
          <option value="">
            Use the source label, then detect from the text
          </option>
          <option value="IN">India (IN)</option>
          <option value="AE">UAE (AE)</option>
          <option value="SA">Saudi Arabia (SA)</option>
          <option value="AU">Australia (AU)</option>
          <option value="other">Other market (excluded)</option>
        </select>
      </label>
      {tokenRequired ? (
        <label className="block text-sm">
          <span className="mb-1 block text-muted">Admin token</span>
          <input
            type="password"
            name="token"
            autoComplete="off"
            className={field}
          />
        </label>
      ) : null}
      <p className="text-xs text-muted">
        Text is scrubbed of personal details before it is stored. Do not import
        private data.
      </p>
      <button
        type="submit"
        disabled={busy}
        className="rounded-full bg-accent-strong px-5 py-2 text-sm font-medium text-white disabled:opacity-50"
      >
        {busy ? "Importing…" : "Import"}
      </button>
      {result ? (
        <pre
          role="status"
          className="overflow-x-auto rounded-xl bg-surface-2 p-3 text-xs text-muted"
        >
          {result}
        </pre>
      ) : null}
    </form>
  );
}
