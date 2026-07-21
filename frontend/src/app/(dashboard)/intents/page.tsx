"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import type { AuctionState } from "@stellar-intent/shared";
import { stroopsToDecimal } from "@stellar-intent/shared";
import { PageHeader } from "@/components/PageHeader";
import { useIntentHistory } from "@/lib/history";
import { useIntentClient } from "@/lib/settings";

function timeAgo(ts: number) {
  const d = Date.now() - ts;
  const m = Math.floor(d / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  return `${Math.floor(m / 60)}h ago`;
}

export default function IntentsPage() {
  const { records, patch, clear } = useIntentHistory();
  const client = useIntentClient();
  const [busy, setBusy] = useState<string | null>(null);
  const [live, setLive] = useState<AuctionState[]>([]);
  const [liveError, setLiveError] = useState<string | null>(null);

  const refreshLive = useCallback(async () => {
    try {
      const { auctions } = await client.listAuctions();
      setLive(auctions);
      setLiveError(null);
      for (const a of auctions) {
        if (a.status === "closed" || a.status === "filled") {
          patch(a.intent_hash, {
            status: "closed",
            winner: a.winner?.solver_id ?? null,
            detail: a.winner
              ? `amount_out=${stroopsToDecimal(BigInt(a.winner.amount_out))}`
              : undefined,
          });
        }
      }
    } catch (e) {
      setLiveError(String(e));
    }
  }, [client, patch]);

  useEffect(() => {
    void refreshLive();
    const id = setInterval(() => void refreshLive(), 3000);
    return () => clearInterval(id);
  }, [refreshLive]);

  const closeAuction = async (hash: string) => {
    setBusy(hash);
    try {
      const { auction } = await client.closeAuction(hash);
      patch(hash, {
        status: "closed",
        winner: auction.winner?.solver_id ?? null,
        detail: auction.winner
          ? `amount_out=${stroopsToDecimal(BigInt(auction.winner.amount_out))}`
          : undefined,
      });
      await refreshLive();
    } catch (e) {
      patch(hash, { status: "error", detail: String(e) });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div>
      <PageHeader
        eyebrow="Trade"
        title="Intents"
        description="Live Order Flow Auctions from the Intent API, plus your local history."
        tourId="intents-header"
        actions={
          <>
            <button
              type="button"
              onClick={() => void refreshLive()}
              className="btn-outline h-9 px-4"
              data-tour="intents-refresh"
            >
              Refresh
            </button>
            {records.length > 0 && (
              <button type="button" onClick={clear} className="btn-ghost h-9 px-3">
                Clear history
              </button>
            )}
          </>
        }
      />

      {liveError && (
        <div className="mb-6 rounded-[var(--radius)] border border-[var(--danger)]/30 bg-[var(--danger-soft)] px-4 py-3 text-sm text-[var(--danger)]">
          Live auctions unavailable: {liveError}
        </div>
      )}

      <div className="space-y-8">
        <section data-tour="intents-live">
          <div className="mb-3 flex items-baseline justify-between">
            <h2 className="text-sm font-semibold text-[var(--ink)]">Live auctions</h2>
            <span className="mono text-xs text-[var(--muted)]">{live.length}</span>
          </div>
          <div className="panel overflow-hidden">
            {live.length === 0 ? (
              <div className="px-5 py-10 text-center">
                <p className="text-sm text-[var(--muted)]">
                  No auctions in API memory yet. Sign a swap intent to open your first Order Flow Auction.
                </p>
                <Link href="/swap" className="btn-accent mt-4 inline-flex min-h-11 items-center px-5">
                  Run your first swap
                </Link>
              </div>
            ) : (
              <ul className="divide-y divide-[var(--line)]">
                {live.map((a) => (
                  <li
                    key={a.intent_hash}
                    className="flex flex-wrap items-center gap-4 px-5 py-4"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`status-pill status-${a.status}`}>{a.status}</span>
                        <span className="text-xs text-[var(--muted)]">
                          {a.bids.length} bid{a.bids.length === 1 ? "" : "s"}
                        </span>
                      </div>
                      <p className="mono truncate text-[0.7rem] text-[var(--muted)]">
                        {a.intent_hash}
                      </p>
                      {a.bids.map((b) => (
                        <p
                          key={b.solver_id}
                          className="flex justify-between gap-4 text-xs text-[var(--ink-soft)] sm:max-w-md"
                        >
                          <span>{b.solver_id}</span>
                          <span className="mono">
                            {stroopsToDecimal(BigInt(b.amount_out))}
                          </span>
                        </p>
                      ))}
                      {a.winner && (
                        <p className="text-xs font-semibold text-[var(--success)]">
                          Winner {a.winner.solver_id} ·{" "}
                          {stroopsToDecimal(BigInt(a.winner.amount_out))}
                        </p>
                      )}
                    </div>
                    {a.status === "open" && (
                      <button
                        type="button"
                        onClick={() => void closeAuction(a.intent_hash)}
                        disabled={busy === a.intent_hash}
                        className="btn-accent h-9 px-4 disabled:opacity-50"
                      >
                        {busy === a.intent_hash ? "Closing…" : "Close"}
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        <section data-tour="intents-history">
          <div className="mb-3 flex items-baseline justify-between">
            <h2 className="text-sm font-semibold text-[var(--ink)]">Local history</h2>
            <span className="mono text-xs text-[var(--muted)]">{records.length}</span>
          </div>
          <div className="panel overflow-hidden">
            {records.length === 0 ? (
              <p className="px-5 py-10 text-center text-sm text-[var(--muted)]">
                No local intents yet.
              </p>
            ) : (
              <ul className="divide-y divide-[var(--line)]">
                {records.map((r) => (
                  <li
                    key={r.intentHash}
                    className="flex flex-wrap items-center gap-4 px-5 py-4"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold">{r.direction}</span>
                        <span className={`status-pill status-${r.status}`}>{r.status}</span>
                      </div>
                      <p className="text-xs text-[var(--muted)]">
                        {r.amountIn} in · min {r.minOut} out · {timeAgo(r.createdAt)}
                      </p>
                      <p className="mono truncate text-[0.7rem] text-[var(--muted)]">
                        {r.intentHash}
                      </p>
                      {r.winner && (
                        <p className="text-xs text-[var(--success)]">Winner: {r.winner}</p>
                      )}
                      {r.detail && (
                        <p className="text-xs text-[var(--muted)]">{r.detail}</p>
                      )}
                    </div>
                    {r.status === "open" && (
                      <button
                        type="button"
                        onClick={() => void closeAuction(r.intentHash)}
                        disabled={busy === r.intentHash}
                        className="btn-accent h-9 px-4 disabled:opacity-50"
                      >
                        {busy === r.intentHash ? "Closing…" : "Close"}
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
