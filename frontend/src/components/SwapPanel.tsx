"use client";

import { useCallback, useEffect, useState } from "react";
import {
  createSwapIntent,
  decimalToStroops,
  hashIntent,
  stroopsToDecimal,
  getDefaultAssets,
  contractAsset,
  type AuctionState,
  type QuoteResult,
} from "@stellar-intent/shared";
import { useWallet } from "@/lib/wallets";
import { useIntentClient, useSettings } from "@/lib/settings";
import { useIntentHistory } from "@/lib/history";
import {
  ContractInvocationPanel,
  DemoProcessTimeline,
  type DemoStage,
  type InvocationRow,
} from "@/components/DemoProcess";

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

const LIVE_DEMO_DEFAULT = process.env.NEXT_PUBLIC_LIVE_DEMO === "true";
const DEMO_TOKEN_IN = process.env.NEXT_PUBLIC_DEMO_TOKEN_IN;
const DEMO_TOKEN_OUT = process.env.NEXT_PUBLIC_DEMO_TOKEN_OUT;
const REACTOR_ID = process.env.NEXT_PUBLIC_REACTOR_ID;

export function SwapPanel() {
  const client = useIntentClient();
  const { settings, update } = useSettings();
  const { address, connect, connecting, signMessage } = useWallet();
  const { add, patch } = useIntentHistory();

  const [amount, setAmount] = useState("1");
  const [direction, setDirection] = useState<"USDC_XLM" | "XLM_USDC">("XLM_USDC");
  const [quotes, setQuotes] = useState<QuoteResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [intentStatus, setIntentStatus] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [latency, setLatency] = useState<number | null>(null);
  const [liveAuction, setLiveAuction] = useState<AuctionState | null>(null);
  const [stage, setStage] = useState<DemoStage>("idle");
  const [stageDetail, setStageDetail] = useState<string | null>(null);
  const [invocations, setInvocations] = useState<InvocationRow[]>([]);
  const [txHash, setTxHash] = useState<string | null>(null);
  const [explorer, setExplorer] = useState<string | null>(null);
  const [demoReady, setDemoReady] = useState(false);
  const [demoUser, setDemoUser] = useState<string | null>(null);
  const [reactorId, setReactorId] = useState<string | null>(REACTOR_ID ?? null);
  const liveDemo = LIVE_DEMO_DEFAULT || settings.expertMode;

  useEffect(() => {
    if (LIVE_DEMO_DEFAULT && !settings.expertMode) {
      update({ expertMode: true, auctionDurationSec: Math.min(settings.auctionDurationSec, 8) });
    }
    void client
      .demoStatus()
      .then((s) => {
        setDemoReady(s.settle_ready);
        setDemoUser(s.demo_user);
        if (s.reactor_id) setReactorId(s.reactor_id);
      })
      .catch(() => setDemoReady(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- hydrate once
  }, []);

  const best = quotes.find((q) => q.mode === "best_combined") ?? quotes[0];

  const fetchQuotes = useCallback(async () => {
    setLoading(true);
    setIntentStatus(null);
    setLiveAuction(null);
    setInvocations([]);
    setTxHash(null);
    setExplorer(null);
    setStage("quoting");
    setStageDetail("Pathfinder querying SDEX + Soroban venues…");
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
      if (list.length === 0) {
        setIntentStatus("No routes found for this pair/amount.");
        setStage("failed");
      } else {
        setIntentStatus(
          liveDemo
            ? "Quotes ready — Live Demo will settle via IntentReactor on testnet after OFA."
            : "Quotes ready — sign an intent to open the auction.",
        );
        setStage("idle");
        setStageDetail(null);
      }
    } catch (e) {
      setIntentStatus(`Quote failed: ${String(e)}`);
      setStage("failed");
      setStageDetail(String(e));
    } finally {
      setLoading(false);
    }
  }, [amount, direction, address, client, liveDemo]);

  const signAndSubmitIntent = async () => {
    if (!liveDemo && !address) {
      await connect();
      return;
    }
    if (!best) {
      setIntentStatus("Fetch quotes first.");
      return;
    }

    setSubmitting(true);
    setLiveAuction(null);
    setInvocations([]);
    setTxHash(null);
    setExplorer(null);
    setStage("signing");
    setStageDetail(
      liveDemo
        ? "Live Demo: signing with funded demo account (Expert / demo signature)…"
        : "Requesting wallet signature…",
    );

    // Live demo settles against DEMOIN→DEMOOUT reactor inventory.
    const useDemoCorridor = liveDemo && DEMO_TOKEN_IN && DEMO_TOKEN_OUT && demoUser;
    const assets = getDefaultAssets(settings.network);
    const token_in = useDemoCorridor
      ? contractAsset(DEMO_TOKEN_IN, "DEMOIN")
      : direction === "USDC_XLM"
        ? assets.usdc
        : assets.xlm;
    const token_out = useDemoCorridor
      ? contractAsset(DEMO_TOKEN_OUT, "DEMOOUT")
      : direction === "USDC_XLM"
        ? assets.xlm
        : assets.usdc;

    const amount_in = useDemoCorridor
      ? decimalToStroops(amount).toString()
      : decimalToStroops(amount).toString();
    const slipNum = BigInt(10000 - settings.slippageBps);
    const min_out = useDemoCorridor
      ? ((BigInt(amount_in) * 95n) / 100n).toString() // demo inventory fill uses min_out from bid
      : ((BigInt(best.amount_out) * slipNum) / BigInt(10000)).toString();

    // For live demo fill, min_out must be coverable by solver DEMOOUT balance.
    // Use a small min so inventory settle succeeds; OFA bid still shows competitive amount.
    const demoMinOut = useDemoCorridor
      ? (BigInt(amount_in) * 90n) / 100n
      : BigInt(min_out);

    const signer = useDemoCorridor ? demoUser! : address!;
    const intent = createSwapIntent({
      signer,
      token_in,
      token_out,
      amount_in,
      min_amount_out: demoMinOut.toString(),
      auction_duration_sec: settings.auctionDurationSec,
      network: settings.network,
    });
    const intent_hash = hashIntent(intent);

    add({
      intentHash: intent_hash,
      createdAt: Date.now(),
      direction: useDemoCorridor
        ? "DEMOIN → DEMOOUT"
        : direction === "USDC_XLM"
          ? "USDC → XLM"
          : "XLM → USDC",
      amountIn: amount,
      minOut: stroopsToDecimal(demoMinOut),
      status: "open",
    });

    try {
      let signature: string;
      if (liveDemo || settings.expertMode) {
        signature = "demo";
        setIntentStatus("Live Demo — opening OFA with demo signature…");
      } else {
        try {
          signature = await signMessage(intent_hash);
        } catch (signErr) {
          console.warn("Wallet signMessage failed; using demo signature", signErr);
          signature = "demo";
          setIntentStatus("Wallet signing unavailable — demo mode…");
        }
      }

      const signed = { intent, intent_hash, signature, public_key: signer };
      const { auction: opened } = await client.submitIntent(signed);
      setLiveAuction(opened);
      setStage("auction");
      setStageDetail(`Auction open · ${settings.auctionDurationSec}s · waiting for solver bids`);
      setIntentStatus(`Auction open · ${settings.auctionDurationSec}s window`);

      const closed = await runAuction(client, intent_hash, (a) => {
        setLiveAuction(a);
        if (a.status === "open") {
          const left = Math.max(0, a.closes_at - Math.floor(Date.now() / 1000));
          setStageDetail(
            `${a.bids.length} bid${a.bids.length === 1 ? "" : "s"} · ${left}s left`,
          );
          setIntentStatus(
            `Auction open · ${a.bids.length} bid${a.bids.length === 1 ? "" : "s"} · ${left}s left`,
          );
        }
      });

      const winner = closed.winner?.solver_id ?? null;
      const out = closed.winner
        ? stroopsToDecimal(BigInt(closed.winner.amount_out))
        : null;

      if (!winner) {
        setStage("failed");
        setStageDetail("No solver bids — is reference-solver running?");
        setIntentStatus("Closed — no bids (start `npm run dev:solver`)");
        patch(intent_hash, { status: "error", detail: "no bids" });
        return;
      }

      setLiveAuction(closed);
      setIntentStatus(`Won by ${winner}${out ? ` · ${out} out` : ""}`);

      // Live demo: invoke IntentReactor.fill on testnet
      if (liveDemo && demoReady) {
        setStage("settling");
        setStageDetail(`Invoking IntentReactor.fill on testnet…`);
        setIntentStatus("Settling on-chain via IntentReactor.fill()…");
        setInvocations([
          {
            step: 1,
            contract: reactorId ?? "REACTOR",
            method: "fill",
            args: {
              user: signer,
              intent_hash,
              amount_in,
              min_amount_out: closed.winner!.amount_out,
            },
            status: "submitting",
          },
        ]);

        const settle = await client.demoSettle(intent_hash);
        if (settle.status === "filled" && settle.tx_hash) {
          setInvocations(
            (settle.invocations as InvocationRow[]) ?? [
              {
                step: 1,
                contract: settle.reactor_id ?? reactorId ?? "",
                method: "fill",
                args: {},
                status: settle.dry_run ? "dry_run" : "success",
              },
            ],
          );
          setTxHash(settle.tx_hash);
          setExplorer(settle.explorer ?? null);
          setLiveAuction(settle.auction ?? closed);
          setStage("filled");
          setStageDetail(
            settle.dry_run
              ? "Dry-run fill (set SETTLE_DRY_RUN=false for ledger)"
              : "Ledger confirmed",
          );
          setIntentStatus(
            settle.dry_run
              ? `Filled (dry-run) · ${settle.tx_hash}`
              : `Filled on testnet · tx ${settle.tx_hash.slice(0, 12)}…`,
          );
          patch(intent_hash, {
            status: "filled",
            winner,
            detail: `tx=${settle.tx_hash}${settle.explorer ? ` · ${settle.explorer}` : ""}`,
          });
        } else {
          setStage("failed");
          setStageDetail(settle.error ?? "Settle failed");
          setIntentStatus(`Settle failed: ${settle.error ?? "unknown"}`);
          setInvocations((prev) =>
            prev.map((i) => ({ ...i, status: "failed" })),
          );
          patch(intent_hash, {
            status: "error",
            detail: settle.error ?? "settle failed",
          });
        }
      } else {
        // Poll for solver-driven settle
        setStage("settling");
        setStageDetail("Waiting for solver settle…");
        let filled = closed;
        const settleDeadline = Date.now() + 45_000;
        while (Date.now() < settleDeadline) {
          await sleep(1200);
          const { auction } = await client.getAuction(intent_hash);
          setLiveAuction(auction);
          filled = auction;
          if (auction.status === "filled" || auction.status === "failed") break;
        }
        if (filled.status === "filled") {
          setStage("filled");
          setTxHash(filled.tx_hash ?? null);
          setIntentStatus(`Filled${out ? ` · ${out} out` : ""}`);
          patch(intent_hash, { status: "filled", winner });
        } else {
          setStage("idle");
          setIntentStatus(
            `Won by ${winner}${out ? ` · ${out} out` : ""} (settle pending — enable Live Demo for on-chain fill)`,
          );
          patch(intent_hash, { status: "closed", winner });
        }
      }
    } catch (e) {
      setIntentStatus(`Error: ${String(e)}`);
      setStage("failed");
      setStageDetail(String(e));
      patch(intent_hash, { status: "error", detail: String(e) });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:items-start">
      <section className="panel" data-tour="swap-ticket">
        <div className="panel-header">
          <h2 className="text-sm font-semibold text-[var(--ink)]">Trade ticket</h2>
          {latency !== null && (
            <span className="mono text-xs text-[var(--muted)]">{latency}ms</span>
          )}
        </div>
        <div className="panel-body space-y-5">
          {LIVE_DEMO_DEFAULT && (
            <div
              className="rounded-[var(--radius)] border border-[var(--accent)] bg-[var(--accent-soft)] px-3 py-2 text-xs text-[var(--ink-soft)]"
              data-tour="live-demo-banner"
            >
              <strong className="text-[var(--ink)]">Live Demo mode</strong>
              {" — "}
              Quote → OFA → <span className="mono">IntentReactor.fill</span> on
              Stellar testnet
              {demoReady ? " (settle ready)" : " (start API with .env from bootstrap)"}
              {reactorId && (
                <>
                  {" · "}
                  <a
                    className="text-[var(--accent)] underline"
                    href={`https://stellar.expert/explorer/${settings.network}/contract/${reactorId}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    reactor
                  </a>
                </>
              )}
            </div>
          )}

          <div data-tour="swap-pair">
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
            {liveDemo && DEMO_TOKEN_IN && (
              <p className="mt-2 text-[0.7rem] text-[var(--muted)]">
                Settlement corridor: DEMOIN → DEMOOUT (minted testnet inventory)
              </p>
            )}
          </div>

          <div data-tour="swap-amount">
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
              data-tour="swap-quote"
            >
              {loading ? "Quoting…" : "1 · Get quotes"}
            </button>
            <button
              type="button"
              onClick={() => void signAndSubmitIntent()}
              disabled={submitting || connecting}
              className="btn-accent h-10 w-full"
              data-tour="swap-sign"
            >
              {!liveDemo && !address
                ? "Connect wallet"
                : submitting
                  ? "Running live demo…"
                  : liveDemo
                    ? "2 · Sign · OFA · Settle on-chain"
                    : "Sign intent & open OFA"}
            </button>
          </div>

          <DemoProcessTimeline stage={stage} detail={stageDetail} />

          <div data-tour="swap-status">
            {intentStatus ? (
              <p className="rounded-[var(--radius)] border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs leading-relaxed text-[var(--ink-soft)] whitespace-pre-wrap">
                {intentStatus}
              </p>
            ) : (
              <p className="px-1 text-xs text-[var(--muted)]">
                Status updates appear here after you quote or sign.
              </p>
            )}
          </div>

          <ContractInvocationPanel
            reactorId={reactorId}
            invocations={invocations}
            txHash={txHash}
            explorer={explorer}
            network={settings.network}
          />

          <div
            className="rounded-[var(--radius)] border border-[var(--line)] bg-[var(--bg)] p-3"
            data-tour="swap-auction"
          >
            {liveAuction ? (
              <>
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
              </>
            ) : (
              <p className="text-xs text-[var(--muted)]">
                Live auction bids appear here after you sign an intent.
              </p>
            )}
          </div>
        </div>
      </section>

      <section className="panel" data-tour="swap-routes">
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
                      {q.source ? ` · ${q.source}` : ""}
                      {q.executable === false ? " · non-executable" : ""}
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
