"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export type CheckRow = {
  key: string;
  label: string;
  blocking: boolean;
  status: string;
  details: unknown;
};

export function ApproveClient({
  rows,
  runStatus,
  tokenRequired,
}: {
  rows: CheckRow[];
  runStatus: string;
  tokenRequired: boolean;
}) {
  const router = useRouter();
  const [token, setToken] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const blockers = rows.filter((r) => r.blocking && r.status !== "pass").length;

  async function act(action: "checks-run" | "approve") {
    const res = await fetch(`/api/admin/${action}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(token ? { "x-admin-token": token } : {}),
      },
      body: "{}",
    });
    const json = (await res.json().catch(() => ({}))) as {
      approved?: boolean;
      error?: string;
    };
    setMessage(
      !res.ok
        ? (json.error ?? `Failed (${res.status})`)
        : action === "approve"
          ? json.approved
            ? "Run approved and published."
            : "Not approved: blocking checks are failing."
          : "Checks re-run.",
    );
    router.refresh();
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">
        Run status: {runStatus}. Blocking checks failing: {blockers}.
      </p>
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
      <ul className="space-y-2">
        {rows.map((r) => (
          <li
            key={r.key}
            className="rounded-2xl border border-line bg-surface p-4 text-sm"
          >
            <p>
              <strong
                className={
                  r.status === "pass" ? "text-ok-text" : "text-danger-text"
                }
              >
                {r.status.toUpperCase()}
              </strong>{" "}
              {r.blocking ? "(blocking)" : "(advisory)"} {r.label}
            </p>
            <p className="mt-1 break-words text-xs text-muted">
              {JSON.stringify(r.details)}
            </p>
          </li>
        ))}
      </ul>
      <div className="flex gap-3">
        <button
          type="button"
          onClick={() => act("checks-run")}
          className="rounded-full border border-line px-5 py-2 text-sm hover:bg-surface-2"
        >
          Run checks
        </button>
        <button
          type="button"
          disabled={blockers > 0 || rows.length === 0}
          onClick={() => act("approve")}
          className="rounded-full bg-accent-strong px-5 py-2 text-sm font-medium text-white disabled:opacity-40"
        >
          Approve and Publish
        </button>
      </div>
      {message ? (
        <p role="status" className="text-sm text-muted">
          {message}
        </p>
      ) : null}
    </div>
  );
}
