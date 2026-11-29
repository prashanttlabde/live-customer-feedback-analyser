"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

const ACTIONS = [
  { action: "clean", label: "Re-scrub stored items" },
  { action: "checks-run", label: "Run checks" },
] as const;

/** Admin-only. Long AI steps (classify, synthesise) run from the CLI, not from serverless pages. */
export function PipelineButtons({ tokenRequired }: { tokenRequired: boolean }) {
  const router = useRouter();
  const [token, setToken] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function run(action: string) {
    setBusy(true);
    setMessage(null);
    const res = await fetch(`/api/admin/${action}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(token ? { "x-admin-token": token } : {}),
      },
      body: "{}",
    });
    setMessage(res.ok ? "Done." : `Failed (${res.status})`);
    setBusy(false);
    router.refresh();
  }

  return (
    <div className="mt-4 space-y-3">
      {tokenRequired ? (
        <input
          type="password"
          value={token}
          onChange={(e) => setToken(e.target.value)}
          placeholder="Admin token"
          autoComplete="off"
          className="rounded-xl border border-line bg-surface-2 px-3 py-2 text-sm"
        />
      ) : null}
      <div className="flex flex-wrap gap-2">
        {ACTIONS.map((a) => (
          <button
            key={a.action}
            type="button"
            disabled={busy}
            onClick={() => run(a.action)}
            className="rounded-full bg-accent-strong px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
          >
            {a.label}
          </button>
        ))}
      </div>
      <p className="text-xs text-muted">
        Classify, aggregate and synthesise run locally:{" "}
        <code>pnpm pipeline:classify</code>,{" "}
        <code>pnpm pipeline:aggregate</code>,{" "}
        <code>pnpm pipeline:synthesize</code>.
      </p>
      {message ? (
        <p role="status" className="text-xs text-muted">
          {message}
        </p>
      ) : null}
    </div>
  );
}
