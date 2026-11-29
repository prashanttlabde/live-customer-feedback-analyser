"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { AppMode } from "@/lib/config";
import { ADMIN_NAV, WORKSPACE_NAV, type NavItem } from "@/lib/nav";
import { Brand } from "./Brand";
import { CloseIcon, MenuIcon } from "./icons";
import { ModeBadge } from "./ModeBadge";

export type EngineHealth = {
  healthy: boolean;
  runId: string | null;
  items: number;
};

function NavLinks({
  items,
  pathname,
  onNavigate,
}: {
  items: readonly NavItem[];
  pathname: string;
  onNavigate: () => void;
}) {
  return (
    <ul className="space-y-1">
      {items.map((item) => {
        const active = pathname === item.href;
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={`flex items-center justify-between rounded-xl px-3 py-2 text-sm ${
                active
                  ? "bg-surface-2 text-text"
                  : "text-muted hover:bg-surface-2 hover:text-text"
              }`}
            >
              <span>{item.label}</span>
              {item.badge ? (
                <span className="rounded-full bg-accent-strong px-2 py-0.5 text-xs text-white">
                  {item.badge}
                </span>
              ) : null}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export function Sidebar({
  mode,
  health,
}: {
  mode: AppMode;
  health: EngineHealth;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const close = () => setOpen(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        menuButton.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <div className="flex items-center justify-between border-b border-line bg-surface px-4 py-3 lg:hidden">
        <Brand />
        <button
          ref={menuButton}
          type="button"
          onClick={() => setOpen(true)}
          aria-expanded={open}
          aria-controls="workspace-nav"
          className="inline-flex items-center gap-2 rounded-full border border-line bg-surface-2 px-3 py-2 text-sm"
        >
          <MenuIcon />
          Menu
        </button>
      </div>
      {open ? (
        <div
          aria-hidden="true"
          onClick={close}
          className="fixed inset-0 z-30 bg-black/60 lg:hidden"
        />
      ) : null}
      <aside
        id="workspace-nav"
        className={`fixed inset-y-0 left-0 z-40 w-72 max-w-[85vw] overflow-y-auto border-r border-line bg-surface p-4 transition-transform lg:sticky lg:top-0 lg:z-auto lg:h-screen lg:w-64 lg:max-w-none lg:translate-x-0 lg:shrink-0 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="mb-6 flex items-center justify-between">
          <Brand />
          <button
            type="button"
            onClick={close}
            aria-label="Close menu"
            className="flex h-9 w-9 items-center justify-center rounded-full text-muted hover:text-text lg:hidden"
          >
            <CloseIcon />
          </button>
        </div>
        <div className="mb-6">
          <ModeBadge mode={mode} />
        </div>
        <nav aria-label="Workspace">
          <p className="mb-2 px-3 text-xs font-medium tracking-widest text-muted">
            WORKSPACE
          </p>
          <NavLinks
            items={WORKSPACE_NAV}
            pathname={pathname}
            onNavigate={close}
          />
          {mode === "admin" ? (
            <>
              <p className="mb-2 mt-6 px-3 text-xs font-medium tracking-widest text-muted">
                ADMIN
              </p>
              <NavLinks
                items={ADMIN_NAV}
                pathname={pathname}
                onNavigate={close}
              />
            </>
          ) : null}
        </nav>
        <div className="mt-8 rounded-2xl border border-line bg-surface-2 p-4 text-sm">
          <p className="font-medium text-text">
            Pipeline engine:{" "}
            <span
              className={health.healthy ? "text-ok-text" : "text-danger-text"}
            >
              {health.healthy ? "Healthy" : "Needs attention"}
            </span>
          </p>
          <p className="mt-1 text-xs text-muted">
            Run: {health.runId ? health.runId.slice(0, 8) : "none"} · Items:{" "}
            {health.items}
          </p>
        </div>
      </aside>
    </>
  );
}
