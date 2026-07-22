"use client";

import type { ReactNode } from "react";
import type { Step, StepTarget } from "react-joyride";

export type TourHref = "/swap" | "/intents" | "/inventory" | "/network" | "/settings";

export type IntentTourStep = Step & {
  data: { href: TourHref };
};

/** Prefer a visible [data-tour] node (mobile vs desktop chrome). */
function tourTarget(id: string): StepTarget {
  return () => {
    const nodes = document.querySelectorAll<HTMLElement>(`[data-tour="${id}"]`);
    for (const el of Array.from(nodes)) {
      if (el.getClientRects().length > 0) return el;
    }
    return nodes[0] ?? null;
  };
}

function Tip({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-2 text-left">
      <div
        className="text-[11px] font-bold uppercase tracking-widest"
        style={{ color: "var(--accent)" }}
      >
        {title}
      </div>
      <div
        className="space-y-2 text-sm leading-relaxed"
        style={{ color: "var(--ink-soft)" }}
      >
        {children}
      </div>
    </div>
  );
}

function P({ children }: { children: ReactNode }) {
  return <p className="m-0">{children}</p>;
}

function Future({ children }: { children: ReactNode }) {
  return (
    <p
      className="m-0 border-l-2 border-amber-400 pl-2.5 text-xs leading-relaxed"
      style={{ color: "var(--muted)" }}
    >
      {children}
    </p>
  );
}

const base = {
  skipBeacon: true,
} as const;

export const TOUR_STEPS: IntentTourStep[] = [
  // ── Shell ──────────────────────────────────────────────
  {
    ...base,
    target: tourTarget("shell-brand"),
    placement: "bottom",
    data: { href: "/swap" },
    content: (
      <Tip title="Shell · Brand">
        <P>
          IntentFlow unifies price discovery across native SDEX order books and Soroban DEXs. Sign a
          swap intent once; solvers compete via Order Flow Auction (OFA) on how to fill it.
        </P>
        <Future>
          [today: quotes, signed intents, OFA, inventory, and network health are live in this app]
        </Future>
      </Tip>
    ),
  },
  {
    ...base,
    target: tourTarget("nav-trade"),
    placement: "bottom",
    data: { href: "/swap" },
    content: (
      <Tip title="Shell · Trade">
        <P>
          Swap opens quotes and auctions. Intents tracks live OFA state and your local history.
        </P>
      </Tip>
    ),
  },
  {
    ...base,
    target: tourTarget("nav-swap"),
    placement: "bottom",
    data: { href: "/swap" },
    content: (
      <Tip title="Shell · Swap">
        <P>
          Compare SDEX-only, Soroban-only, and best-combined routes, then sign a canonical intent to
          open an auction.
        </P>
      </Tip>
    ),
  },
  {
    ...base,
    target: tourTarget("nav-intents"),
    placement: "bottom",
    data: { href: "/swap" },
    content: (
      <Tip title="Shell · Intents">
        <P>
          Live auctions from the Intent API plus browser-local records of intents you opened from
          Swap.
        </P>
      </Tip>
    ),
  },
  {
    ...base,
    target: tourTarget("nav-inventory"),
    placement: "bottom",
    data: { href: "/swap" },
    content: (
      <Tip title="Shell · Inventory">
        <P>
          Under Capital: warehouse balances the reference solver uses when hybrid routes need capital
          between venues — balance, reserved, and available per asset.
        </P>
        <Future>
          [today: seeded warehouse positions] [future: live solver capital pools and reservations
          across competing solvers]
        </Future>
      </Tip>
    ),
  },
  {
    ...base,
    target: tourTarget("nav-network"),
    placement: "bottom",
    data: { href: "/swap" },
    content: (
      <Tip title="Shell · Network">
        <P>
          Under System: ping the Intent API and inspect Horizon, Soroban RPC, explorer, and indexed
          liquidity edge counts.
        </P>
      </Tip>
    ),
  },
  {
    ...base,
    target: tourTarget("nav-settings"),
    placement: "bottom",
    data: { href: "/swap" },
    content: (
      <Tip title="Shell · Settings">
        <P>
          Browser-stored prefs: slippage bps, auction duration, testnet/mainnet, API URL, and expert
          mode. Restart this guide from there anytime.
        </P>
      </Tip>
    ),
  },
  {
    ...base,
    target: tourTarget("shell-status"),
    placement: "bottom",
    data: { href: "/swap" },
    content: (
      <Tip title="Shell · Workspace footer">
        <P>
          Shows the UI network (testnet/mainnet) and the Intent API base URL this workspace is
          talking to.
        </P>
        <Future>
          [ops: run Intent API on :8787 and the reference solver so auctions receive bids]
        </Future>
      </Tip>
    ),
  },
  {
    ...base,
    target: tourTarget("shell-header"),
    placement: "bottom",
    data: { href: "/swap" },
    content: (
      <Tip title="Shell · Top bar">
        <P>Breadcrumb for the current page. Wallet connect lives on the right.</P>
      </Tip>
    ),
  },
  {
    ...base,
    target: tourTarget("shell-wallet"),
    placement: "bottom",
    data: { href: "/swap" },
    content: (
      <Tip title="Shell · Wallet">
        <P>
          Connect via Stellar Wallets Kit (Freighter by default) on Testnet before signing swap
          intents. Connected menus copy address, open explorer, or disconnect.
        </P>
        <Future>
          [today: Freighter signing for canonical intent hashes] [future: broader kit wallets +
          composable-auth session flows]
        </Future>
      </Tip>
    ),
  },

  // ── Swap ───────────────────────────────────────────────
  {
    ...base,
    target: tourTarget("swap-header"),
    placement: "bottom",
    data: { href: "/swap" },
    content: (
      <Tip title="Swap · Lifecycle">
        <P>
          Quote → sign intent → Order Flow Auction → solver bid → close. This page is where you start
          that loop.
        </P>
        <Future>
          [today: end-to-end OFA against the Intent API] [future: IntentReactor on-chain settlement —
          not yet deployed to testnet]
        </Future>
      </Tip>
    ),
  },
  {
    ...base,
    target: tourTarget("swap-ticket"),
    placement: "right",
    data: { href: "/swap" },
    content: (
      <Tip title="Swap · Trade ticket">
        <P>
          Pick pair and amount, fetch Pathfinder quotes, then sign to open an auction. Latency (ms)
          appears after a successful quote.
        </P>
      </Tip>
    ),
  },
  {
    ...base,
    target: tourTarget("swap-pair"),
    placement: "right",
    data: { href: "/swap" },
    content: (
      <Tip title="Swap · Pair">
        <P>
          Toggle XLM → USDC or USDC → XLM. Asset registries follow the network selected in Settings.
        </P>
        <Future>[today: XLM/USDC pair] [future: multi-asset matrix from the indexer graph]</Future>
      </Tip>
    ),
  },
  {
    ...base,
    target: tourTarget("swap-amount"),
    placement: "right",
    data: { href: "/swap" },
    content: (
      <Tip title="Swap · Amount">
        <P>
          Human-readable input amount. The line under the field shows active slippage %, auction
          duration, and network from Settings.
        </P>
      </Tip>
    ),
  },
  {
    ...base,
    target: tourTarget("swap-quote"),
    placement: "top",
    data: { href: "/swap" },
    content: (
      <Tip title="Swap · Get quotes">
        <P>
          Calls the Intent API Pathfinder. You get side-by-side routes tagged sdex_only, soroban_only,
          and best_combined with hops, price impact, and inventory flags.
        </P>
        <Future>
          [today: unified quote across SDEX + Soroban venues] [future: richer venue coverage and
          stableswap curves]
        </Future>
      </Tip>
    ),
  },
  {
    ...base,
    target: tourTarget("swap-sign"),
    placement: "top",
    data: { href: "/swap" },
    content: (
      <Tip title="Swap · Sign & open OFA">
        <P>
          Builds a canonical swap intent, hashes it, requests a wallet signature, then POST-submits to
          open an Order Flow Auction for the duration in Settings.
        </P>
        <Future>
          [today: signed intent + auction + IntentReactor.fill with explorer tx link] [future:
          wallet-native auth entries for production users]
        </Future>
      </Tip>
    ),
  },
  {
    ...base,
    target: tourTarget("swap-status"),
    placement: "top",
    data: { href: "/swap" },
    content: (
      <Tip title="Swap · Status line">
        <P>
          Progress and errors for quoting, signing, auction countdown, and winner. Empty until you
          run a quote or submit.
        </P>
      </Tip>
    ),
  },
  {
    ...base,
    target: tourTarget("swap-auction"),
    placement: "top",
    data: { href: "/swap" },
    content: (
      <Tip title="Swap · Live auction">
        <P>
          While an auction is open, bids from solvers appear here with amount_out. When closed, the
          winner is highlighted.
        </P>
        <Future>
          [today: reference solver bids when running] [future: open competitive solver network]
        </Future>
      </Tip>
    ),
  },
  {
    ...base,
    target: tourTarget("swap-routes"),
    placement: "left",
    data: { href: "/swap" },
    content: (
      <Tip title="Swap · Route comparison">
        <P>
          Each quote shows execution env, hop count, impact bps, and venue path. Best-combined is
          highlighted when Pathfinder picks it.
        </P>
        <Future>
          [today: classic and Soroban cannot share one tx — hybrid needs inventory] [future: sequential
          settlement orchestration on-chain]
        </Future>
      </Tip>
    ),
  },

  // ── Intents ────────────────────────────────────────────
  {
    ...base,
    target: tourTarget("intents-header"),
    placement: "bottom",
    data: { href: "/intents" },
    content: (
      <Tip title="Intents · Overview">
        <P>
          Live Order Flow Auctions from the Intent API, plus your local history of intents opened from
          this browser.
        </P>
      </Tip>
    ),
  },
  {
    ...base,
    target: tourTarget("intents-refresh"),
    placement: "bottom",
    data: { href: "/intents" },
    content: (
      <Tip title="Intents · Refresh">
        <P>
          Manually re-fetches GET auctions. The page also polls every few seconds while you stay here.
        </P>
      </Tip>
    ),
  },
  {
    ...base,
    target: tourTarget("intents-live"),
    placement: "top",
    data: { href: "/intents" },
    content: (
      <Tip title="Intents · Live auctions">
        <P>
          Open auctions show bid count and per-solver amounts. Close ends the window early and records
          the winner when present.
        </P>
        <Future>
          [today: in-memory API auctions + close] [future: durable auction store and fill receipts]
        </Future>
      </Tip>
    ),
  },
  {
    ...base,
    target: tourTarget("intents-history"),
    placement: "top",
    data: { href: "/intents" },
    content: (
      <Tip title="Intents · Local history">
        <P>
          Stored in your browser: direction, amount, min-out, status, and winner. Clear history wipes
          local records only — not API auctions.
        </P>
      </Tip>
    ),
  },

  // ── Inventory ──────────────────────────────────────────
  {
    ...base,
    target: tourTarget("inventory-header"),
    placement: "bottom",
    data: { href: "/inventory" },
    content: (
      <Tip title="Inventory · Overview">
        <P>
          Seeded hybrid-route inventory tracked by the Intent API — capital solvers need when a route
          crosses SDEX and Soroban.
        </P>
      </Tip>
    ),
  },
  {
    ...base,
    target: tourTarget("inventory-refresh"),
    placement: "bottom",
    data: { href: "/inventory" },
    content: (
      <Tip title="Inventory · Refresh">
        <P>Re-loads positions from GET inventory on the Intent API.</P>
      </Tip>
    ),
  },
  {
    ...base,
    target: tourTarget("inventory-table"),
    placement: "top",
    data: { href: "/inventory" },
    content: (
      <Tip title="Inventory · Positions">
        <P>
          Asset id, balance, reserved, and available (balance − reserved) in human units. Empty when
          the API reports no positions.
        </P>
        <Future>
          [today: seeded warehouse for the reference solver] [future: multi-solver capital markets]
        </Future>
      </Tip>
    ),
  },

  // ── Network ────────────────────────────────────────────
  {
    ...base,
    target: tourTarget("network-header"),
    placement: "bottom",
    data: { href: "/network" },
    content: (
      <Tip title="Network · Overview">
        <P>Intent API status and the Stellar endpoints this workspace uses for the selected network.</P>
      </Tip>
    ),
  },
  {
    ...base,
    target: tourTarget("network-ping"),
    placement: "bottom",
    data: { href: "/network" },
    content: (
      <Tip title="Network · Ping">
        <P>Hits GET /health on your configured Intent API URL. Use this when quotes or auctions fail.</P>
      </Tip>
    ),
  },
  {
    ...base,
    target: tourTarget("network-health"),
    placement: "bottom",
    data: { href: "/network" },
    content: (
      <Tip title="Network · Health card">
        <P>
          Online/offline indicator plus indexed liquidity edge count when the API responds.
        </P>
      </Tip>
    ),
  },
  {
    ...base,
    target: tourTarget("network-table"),
    placement: "top",
    data: { href: "/network" },
    content: (
      <Tip title="Network · Endpoints">
        <P>
          Intent API URL, API vs UI network, Soroban RPC, Horizon, explorer base, edge count, and last
          graph update time.
        </P>
      </Tip>
    ),
  },

  // ── Settings ───────────────────────────────────────────
  {
    ...base,
    target: tourTarget("settings-header"),
    placement: "bottom",
    data: { href: "/settings" },
    content: (
      <Tip title="Settings · Overview">
        <P>
          Stored in your browser. Applies to quotes (slippage/min-out), intents (auction duration), and
          wallet signing network.
        </P>
      </Tip>
    ),
  },
  {
    ...base,
    target: tourTarget("settings-reset"),
    placement: "bottom",
    data: { href: "/settings" },
    content: (
      <Tip title="Settings · Reset defaults">
        <P>Restores slippage, auction duration, network, API URL, and expert mode to shipped defaults.</P>
      </Tip>
    ),
  },
  {
    ...base,
    target: tourTarget("settings-slippage"),
    placement: "bottom",
    data: { href: "/settings" },
    content: (
      <Tip title="Settings · Slippage">
        <P>
          Max price movement before min-out protects the fill. Presets at 0.1% / 0.5% / 1%, or custom
          bps.
        </P>
      </Tip>
    ),
  },
  {
    ...base,
    target: tourTarget("settings-auction"),
    placement: "bottom",
    data: { href: "/settings" },
    content: (
      <Tip title="Settings · Auction duration">
        <P>
          How long solvers compete (2–20s) before the auction closes. Written into each new swap
          intent.
        </P>
      </Tip>
    ),
  },
  {
    ...base,
    target: tourTarget("settings-network"),
    placement: "bottom",
    data: { href: "/settings" },
    content: (
      <Tip title="Settings · Network">
        <P>
          Testnet or mainnet — drives asset registry, wallet passphrase, and explorer links. Match
          this to your Intent API.
        </P>
      </Tip>
    ),
  },
  {
    ...base,
    target: tourTarget("settings-api"),
    placement: "bottom",
    data: { href: "/settings" },
    content: (
      <Tip title="Settings · Intent API">
        <P>
          Base URL for quotes, auctions, and inventory. Local default is http://127.0.0.1:8787.
        </P>
      </Tip>
    ),
  },
  {
    ...base,
    target: tourTarget("settings-expert"),
    placement: "top",
    data: { href: "/settings" },
    content: (
      <Tip title="Settings · Expert mode">
        <P>
          When on, Skip Freighter and open auctions with a demo signature against the testnet Intent
          API — useful for faster local loops when wallet signing is unavailable.
        </P>
        <Future>
          [today: optional demo signature for testnet API flows only — quotes and OFA remain real]
          [future: remove once composable-auth signing is universal]
        </Future>
      </Tip>
    ),
  },
  {
    ...base,
    target: tourTarget("settings-guide"),
    placement: "top",
    data: { href: "/settings" },
    content: (
      <Tip title="Settings · Restart guide">
        <P>
          Replays this walkthrough from the shell. You have now covered Swap, Intents, Inventory,
          Network, and Settings — reopen anytime from here.
        </P>
        <Future>
          [today: full product surface in this tour] [future: on-chain IntentReactor fills + multi-solver
          competition]
        </Future>
      </Tip>
    ),
  },
];
