"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { useSettings } from "@/lib/settings";
import { WalletButton } from "./WalletButton";

interface NavItem {
  href: string;
  label: string;
  icon: ReactNode;
  tour: string;
}

interface NavGroup {
  label: string;
  tour: string;
  items: NavItem[];
}

const NAV: NavGroup[] = [
  {
    label: "Trade",
    tour: "nav-trade",
    items: [
      { href: "/swap", label: "Swap", icon: <IconSwap />, tour: "nav-swap" },
      { href: "/intents", label: "Intents", icon: <IconAuction />, tour: "nav-intents" },
    ],
  },
  {
    label: "Capital",
    tour: "nav-capital",
    items: [
      { href: "/inventory", label: "Inventory", icon: <IconInventory />, tour: "nav-inventory" },
    ],
  },
  {
    label: "System",
    tour: "nav-system",
    items: [
      { href: "/network", label: "Network", icon: <IconNetwork />, tour: "nav-network" },
      { href: "/settings", label: "Settings", icon: <IconSettings />, tour: "nav-settings" },
    ],
  },
];

const FLAT = NAV.flatMap((g) => g.items);

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { settings } = useSettings();
  const current = FLAT.find((t) => t.href === pathname);

  return (
    <div className="relative min-h-screen">
      <div className="app-bg" aria-hidden />

      <div className="relative z-10 flex min-h-screen">
        {/* Sidebar */}
        <aside
          className="sticky top-0 hidden h-screen shrink-0 flex-col border-r border-[var(--line)] bg-[var(--bg-elevated)] md:flex"
          style={{ width: "var(--sidebar-w)" }}
        >
          <div
            className="flex h-[var(--topbar-h)] shrink-0 items-center border-b border-[var(--line)]"
            style={{ paddingInline: "var(--sidebar-pad)" }}
          >
            <Link
              href="/"
              className="group flex min-w-0 items-baseline gap-2"
              data-tour="shell-brand"
            >
              <span
                className="truncate text-[1.05rem] font-semibold tracking-tight text-[var(--ink)]"
                style={{ fontFamily: "var(--font-display)" }}
              >
                Stellar Intent
              </span>
            </Link>
          </div>

          <nav className="sidebar-nav flex flex-1 flex-col gap-5 overflow-y-auto py-4 [scrollbar-gutter:stable]">
            {NAV.map((group) => (
              <div key={group.label} data-tour={group.tour}>
                <p className="sidebar-section-label">{group.label}</p>
                <div className="flex flex-col">
                  {group.items.map((item) => (
                    <Link
                      key={item.href}
                      href={item.href}
                      className="nav-item"
                      data-active={pathname === item.href}
                      data-tour={item.tour}
                    >
                      <span className="nav-item-icon">{item.icon}</span>
                      <span className="truncate">{item.label}</span>
                    </Link>
                  ))}
                </div>
              </div>
            ))}
          </nav>

          <div
            className="shrink-0 border-t border-[var(--line)] py-4"
            style={{ paddingInline: "var(--sidebar-pad)" }}
            data-tour="shell-status"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-[0.65rem] font-bold uppercase tracking-[0.1em] text-[var(--muted)]">
                  Network
                </p>
                <p className="mt-0.5 text-sm font-semibold capitalize text-[var(--ink)]">
                  {settings.network}
                </p>
              </div>
              <span
                className="h-2 w-2 rounded-full bg-[var(--success)]"
                title="Connected workspace"
              />
            </div>
            <p className="mt-2 truncate mono text-[0.65rem] text-[var(--muted)]">
              {settings.apiUrl.replace(/^https?:\/\//, "")}
            </p>
          </div>
        </aside>

        {/* Main */}
        <div className="flex min-w-0 flex-1 flex-col">
          <header
            className="sticky top-0 z-40 flex h-[var(--topbar-h)] items-center justify-between gap-4 border-b border-[var(--line)] bg-[var(--bg-elevated)]/90 px-4 backdrop-blur-md md:px-8"
            data-tour="shell-header"
          >
            <div className="flex min-w-0 items-center gap-3">
              <Link
                href="/"
                className="font-semibold tracking-tight text-[var(--ink)] md:hidden"
                style={{ fontFamily: "var(--font-display)" }}
                data-tour="shell-brand"
              >
                Intent
              </Link>
              <div className="hidden items-center gap-2 text-sm md:flex">
                <span className="text-[var(--muted)]">App</span>
                <span className="text-[var(--line-strong)]">/</span>
                <span className="font-semibold text-[var(--ink)]">
                  {current?.label ?? "Workspace"}
                </span>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <div
                className="max-w-[9rem] truncate text-right text-[0.65rem] text-[var(--muted)] md:hidden"
                data-tour="shell-status"
              >
                <span className="font-semibold capitalize text-[var(--ink)]">{settings.network}</span>
                <span className="mono block truncate">
                  {settings.apiUrl.replace(/^https?:\/\//, "")}
                </span>
              </div>
              <div data-tour="shell-wallet">
                <WalletButton />
              </div>
            </div>
          </header>

          {/* Mobile nav */}
          <nav
            className="flex gap-1 overflow-x-auto border-b border-[var(--line)] bg-[var(--bg-elevated)] px-2 py-2 md:hidden"
            data-tour="nav-trade"
          >
            {FLAT.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="nav-item whitespace-nowrap px-3 py-1.5 text-sm"
                data-active={pathname === item.href}
                data-tour={item.tour}
              >
                {item.label}
              </Link>
            ))}
          </nav>

          <main className="page-enter mx-auto w-full max-w-6xl flex-1 px-4 py-8 md:px-8">
            {children}
          </main>
        </div>
      </div>
    </div>
  );
}

function IconSwap() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
      <path d="M7 10h14l-4-4M17 14H3l4 4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
function IconAuction() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
      <path d="M12 3v18M5 8l7-5 7 5M4 21h16" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
function IconInventory() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
      <path d="M3 7l9-4 9 4v10l-9 4-9-4V7zM3 7l9 4 9-4M12 11v10" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
function IconNetwork() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
      <circle cx="12" cy="5" r="2" />
      <circle cx="5" cy="19" r="2" />
      <circle cx="19" cy="19" r="2" />
      <path d="M12 7v4M12 11l-6 6M12 11l6 6" strokeLinecap="round" />
    </svg>
  );
}
function IconSettings() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
      <circle cx="12" cy="12" r="3" />
      <path
        d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
