"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import type { AppMode } from "@/lib/config";
import { ADMIN_NAV, WORKSPACE_NAV, type NavItem } from "@/lib/nav";
import { Brand } from "./Brand";
import { MenuIcon } from "./icons";
import { ModeBadge } from "./ModeBadge";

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

export function Sidebar({ mode }: { mode: AppMode }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  return (
    <>
      <div className="flex items-center justify-between border-b border-line bg-surface px-4 py-3 lg:hidden">
        <Brand />
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-controls="workspace-nav"
          className="inline-flex items-center gap-2 rounded-full border border-line bg-surface-2 px-3 py-2 text-sm"
        >
          <MenuIcon />
          Menu
        </button>
      </div>
      <aside
        id="workspace-nav"
        className={`${open ? "block" : "hidden"} w-full shrink-0 border-b border-line bg-surface p-4 lg:block lg:min-h-screen lg:w-64 lg:border-b-0 lg:border-r`}
      >
        <div className="mb-6 hidden lg:block">
          <Brand />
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
          <p className="font-medium text-text">Pipeline engine</p>
          <p className="mt-1 text-muted">No run yet</p>
          <p className="mt-1 text-xs text-muted">Run id: none · Items: 0</p>
        </div>
      </aside>
    </>
  );
}
