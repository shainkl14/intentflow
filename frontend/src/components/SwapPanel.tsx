"use client";

import { useCallback, useState } from "react";
import {
  createSwapIntent,
  decimalToStroops,
  hashIntent,
  stroopsToDecimal,
  getDefaultAssets,
  type AuctionState,
  type QuoteResult,
} from "@stellar-intent/shared";
import { useWallet } from "@/lib/wallets";
import { useIntentClient, useSettings } from "@/lib/settings";
import { useIntentHistory } from "@/lib/history";

function modeLabel(mode: string): string {
  switch (mode) {
    case "sdex_only":
      return "SDEX only";
    case "soroban_only":
      return "Soroban only";
    case "best_combined":
      return "Best combined";
    default:
      return mode;
  }
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

async function runAuction(
  client: ReturnType<typeof useIntentClient>,
  intentHash: string,
  onTick: (a: AuctionState) => void,
): Promise<AuctionState> {
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    const { auction } = await client.getAuction(intentHash);
    onTick(auction);
    if (auction.status !== "open") return auction;
    const remaining = auction.closes_at * 1000 - Date.now();
    if (remaining <= 0) break;
    await sleep(Math.min(800, Math.max(200, remaining)));
  }
  const { auction: closed } = await client.closeAuction(intentHash);
  onTick(closed);
  return closed;
}

export function SwapPanel() {
  const client = useIntentClient();
  const { settings } = useSettings();
  const { address, connect, connecting, signMessage } = useWallet();
  const { add, patch } = useIntentHistory();

  const [amount, setAmount] = useState("10");
  const [direction, setDirection] = useState<"USDC_XLM" | "XLM_USDC">("XLM_USDC");
  const [quotes, setQuotes] = useState<QuoteResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [intentStatus, setIntentStatus] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [latency, setLatency] = useState<number | null>(null);
  const [liveAuction, setLiveAuction] = useState<AuctionState | null>(null);

  const best = quotes.find((q) => q.mode === "best_combined") ?? quotes[0];

  const fetchQuotes = useCallback(async () => {
    setLoading(true);
    setIntentStatus(null);
    setLiveAuction(null);
    try {
      const [token_in, token_out] =
        direction === "USDC_XLM" ? ["USDC", "XLM"] : ["XLM", "USDC"];
      const result = await client.quote({
        token_in,
        token_out,
        amount_human: amount,
        source_account: address ?? undefined,
      });
      const list = result.quotes ?? [];
      setQuotes(
        list.filter((q, i, arr) => {
          if (q.mode === "best_combined") return true;
          return !arr.some(
            (x) => x.mode === "best_combined" && x.amount_out === q.amount_out,
          );
        }),
      );
      setLatency(result.latency_ms);
      if (list.length === 0) setIntentStatus("No routes found for this pair/amount.");
    } catch (e) {
      setIntentStatus(`Quote failed: ${String(e)}`);
    } finally {
      setLoading(false);
    }
  }, [amount, direction, address, client]);

  const signAndSubmitIntent = async () => {
    if (!address) {
      await connect();
      return;
    }
    if (!best) {
      setIntentStatus("Fetch quotes first.");
      return;
    }

    const assets = getDefaultAssets(settings.network);
    const [token_in, token_out] =
      direction === "USDC_XLM" ? [assets.usdc, assets.xlm] : [assets.xlm, assets.usdc];
    const amount_in = decimalToStroops(amount).toString();
    const slipNum = BigInt(10000 - settings.slippageBps);
    const min_out = ((BigInt(best.amount_out) * slipNum) / BigInt(10000)).toString();

    setSubmitting(true);
    setLiveAuction(null);
    setIntentStatus("Requesting wallet signature…");

    const intent = createSwapIntent({
      signer: address,
      token_in,
      token_out,
      amount_in,
      min_amount_out: min_out,
      auction_duration_sec: settings.auctionDurationSec,
      network: settings.network,
    });
    const intent_hash = hashIntent(intent);

    add({
      intentHash: intent_hash,
      createdAt: Date.now(),
      direction: direction === "USDC_XLM" ? "USDC → XLM" : "XLM → USDC",
      amountIn: amount,
      minOut: stroopsToDecimal(BigInt(min_out)),
      status: "open",
    });

    try {
      let signature: string;
      if (settings.expertMode) {
        signature = "demo";
        setIntentStatus("Expert mode — opening auction with demo signature…");
      } else {
        try {
          signature = await signMessage(intent_hash);
        } catch (signErr) {
          console.warn("Wallet signMessage failed; using demo signature", signErr);
          signature = "demo";
          setIntentStatus("Wallet signing unavailable — demo mode…");
        }
      }

      const signed = { intent, intent_hash, signature, public_key: address };
      const { auction: opened } = await client.submitIntent(signed);
      setLiveAuction(opened);
      setIntentStatus(`Auction open · ${settings.auctionDurationSec}s window`);

      const closed = await runAuction(client, intent_hash, (a) => {
        setLiveAuction(a);
        if (a.status === "open") {
          setIntentStatus(
            `Auction open · ${a.bids.length} bid${a.bids.length === 1 ? "" : "s"} · ${Math.max(0, a.closes_at - Math.floor(Date.now() / 1000))}s left`,
          );
        }
      });

      const winner = closed.winner?.solver_id ?? null;
      const out = closed.winner
        ? stroopsToDecimal(BigInt(closed.winner.amount_out))
        : null;
      setIntentStatus(
        winner
          ? `Won by ${winner}${out ? ` · ${out} out` : ""}`
          : "Closed — no bids (is the reference solver running?)",
      );
      patch(intent_hash, {
        status: "closed",
        winner,
        detail: out ? `amount_out=${out}` : undefined,
      });
    } catch (e) {
      setIntentStatus(`Error: ${String(e)}`);
      patch(intent_hash, { status: "error", detail: String(e) });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:items-start">
      {/* Trade ticket */}
      <section className="panel">
        <div className="panel-header">
          <h2 className="text-sm font-semibold text-[var(--ink)]">Trade ticket</h2>
          {latency !== null && (
            <span className="mono text-xs text-[var(--muted)]">{latency}ms</span>
          )}
        </div>
        <div className="panel-body space-y-5">
          <div>
            <span className="field-label">Pair</span>
            <div className="seg-group">
              <button
                type="button"
                className="seg-btn"
                data-active={direction === "XLM_USDC"}
                onClick={() => setDirection("XLM_USDC")}
              >
                XLM → USDC
              </button>
              <button
                type="button"
                className="seg-btn"
                data-active={direction === "USDC_XLM"}
                onClick={() => setDirection("USDC_XLM")}
              >
                USDC → XLM
              </button>
            </div>
          </div>

          <div>
            <label className="field-label" htmlFor="swap-amount">
              Amount
            </label>
            <input
              id="swap-amount"
              type="text"
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="field-input mono"
            />
            <p className="mt-2 text-xs text-[var(--muted)]">
              Slippage {settings.slippageBps / 100}% · auction {settings.auctionDurationSec}s ·{" "}
              {settings.network}
            </p>
          </div>

          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => void fetchQuotes()}
              disabled={loading}
              className="btn-outline h-10 w-full"
            >
              {loading ? "Quoting…" : "Get quotes"}
            </button>
            <button
              type="button"
              onClick={() => void signAndSubmitIntent()}
              disabled={submitting || connecting}
              className="btn-accent h-10 w-full"
            >
              {!address
                ? "Connect wallet"
                : submitting
                  ? "Running auction…"
                  : "Sign intent & open OFA"}
            </button>
          </div>

          {intentStatus && (
            <p className="rounded-[var(--radius)] border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs leading-relaxed text-[var(--ink-soft)]">
              {intentStatus}
            </p>
          )}

          {liveAuction && (
            <div className="rounded-[var(--radius)] border border-[var(--line)] bg-[var(--bg)] p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[var(--ink)]">Live auction</span>
                <span className={`status-pill status-${liveAuction.status}`}>
                  {liveAuction.status}
                </span>
              </div>
              <div className="mt-2 space-y-1">
                {liveAuction.bids.length === 0 && (
                  <p className="text-xs text-[var(--muted)]">Waiting for solver bids…</p>
                )}
                {liveAuction.bids.map((b) => (
                  <p
                    key={`${b.solver_id}-${b.amount_out}`}
                    className="flex justify-between gap-2 text-xs text-[var(--ink-soft)]"
                  >
                    <span>{b.solver_id}</span>
                    <span className="mono font-medium">
                      {stroopsToDecimal(BigInt(b.amount_out))}
                    </span>
                  </p>
                ))}
                {liveAuction.winner && (
                  <p className="mt-2 border-t border-[var(--line)] pt-2 text-xs font-semibold text-[var(--success)]">
                    Winner {liveAuction.winner.solver_id}:{" "}
                    {stroopsToDecimal(BigInt(liveAuction.winner.amount_out))}
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Routes */}
      <section className="panel">
        <div className="panel-header">
          <h2 className="text-sm font-semibold text-[var(--ink)]">Route comparison</h2>
          <span className="text-xs text-[var(--muted)]">
            {quotes.length ? `${quotes.length} route${quotes.length === 1 ? "" : "s"}` : "—"}
          </span>
        </div>
        <div className="panel-body">
          {quotes.length === 0 ? (
            <p className="py-10 text-center text-sm text-[var(--muted)]">
              Fetch quotes to compare SDEX, Soroban, and combined routes.
            </p>
          ) : (
            <ul className="divide-y divide-[var(--line)]">
              {quotes.map((q, i) => {
                const isBest = q.mode === "best_combined";
                return (
                  <li
                    key={`${q.mode}-${i}`}
                    className={`flex flex-col gap-1 py-4 first:pt-0 last:pb-0 ${isBest ? "bg-[var(--accent-soft)] -mx-1.5 px-1.5 rounded-[var(--radius)]" : ""}`}
                  >
                    <div className="flex items-baseline justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-[var(--ink)]">
                          {modeLabel(q.mode)}
                        </span>
                        {isBest && (
                          <span className="status-pill status-closed">Best</span>
                        )}
                      </div>
                      <span className="mono text-sm font-semibold text-[var(--accent)]">
                        {stroopsToDecimal(BigInt(q.amount_out))}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--muted)]">
                      {q.route.execution_env} · {q.route.hops.length} hop
                      {q.route.hops.length === 1 ? "" : "s"} · {q.route.price_impact_bps} bps
                      impact
                      {q.route.inventory_required ? " · inventory" : ""}
                    </p>
                    {q.route.hops.map((h, j) => (
                      <p key={j} className="mono text-[0.7rem] text-[var(--muted)]">
                        {h.venue} · {h.pool_or_path}
                      </p>
                    ))}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
