"use client";

import { PageHeader } from "@/components/PageHeader";
import { useSettings, type Network } from "@/lib/settings";
import { useTourContext } from "@/components/tour/TourProvider";

const SLIPPAGE_PRESETS = [10, 50, 100];

export default function SettingsPage() {
  const { settings, update, reset } = useSettings();
  const { restart, completed } = useTourContext();

  return (
    <div>
      <PageHeader
        eyebrow="System"
        title="Settings"
        description="Stored in your browser. Applies to quotes, intents, and wallet signing."
        tourId="settings-header"
        actions={
          <button
            type="button"
            onClick={reset}
            className="btn-outline h-9 px-4"
            data-tour="settings-reset"
          >
            Reset defaults
          </button>
        }
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="panel" data-tour="settings-slippage">
          <div className="panel-header">
            <h2 className="text-sm font-semibold">Slippage tolerance</h2>
            <span className="mono text-xs text-[var(--muted)]">
              {settings.slippageBps} bps
            </span>
          </div>
          <div className="panel-body space-y-4">
            <p className="text-sm text-[var(--muted)]">
              Max price movement before an intent&apos;s min-out protects the fill.
            </p>
            <div className="flex flex-wrap gap-2">
              {SLIPPAGE_PRESETS.map((bps) => (
                <button
                  key={bps}
                  type="button"
                  onClick={() => update({ slippageBps: bps })}
                  className={
                    settings.slippageBps === bps
                      ? "btn-accent h-9 px-3"
                      : "btn-outline h-9 px-3"
                  }
                >
                  {bps / 100}%
                </button>
              ))}
            </div>
            <div>
              <label className="field-label" htmlFor="slippage-bps">
                Custom (bps)
              </label>
              <input
                id="slippage-bps"
                type="number"
                min={1}
                max={5000}
                value={settings.slippageBps}
                onChange={(e) => update({ slippageBps: Number(e.target.value) || 0 })}
                className="field-input mono max-w-[10rem]"
              />
            </div>
          </div>
        </section>

        <section className="panel" data-tour="settings-auction">
          <div className="panel-header">
            <h2 className="text-sm font-semibold">Auction duration</h2>
            <span className="mono text-xs text-[var(--muted)]">
              {settings.auctionDurationSec}s
            </span>
          </div>
          <div className="panel-body space-y-4">
            <p className="text-sm text-[var(--muted)]">
              How long solvers compete before the auction closes.
            </p>
            <input
              type="range"
              min={2}
              max={20}
              value={settings.auctionDurationSec}
              onChange={(e) => update({ auctionDurationSec: Number(e.target.value) })}
              className="w-full accent-[var(--accent)]"
            />
            <div className="flex justify-between text-xs text-[var(--muted)]">
              <span>2s</span>
              <span className="font-semibold text-[var(--ink)]">
                {settings.auctionDurationSec} seconds
              </span>
              <span>20s</span>
            </div>
          </div>
        </section>

        <section className="panel" data-tour="settings-network">
          <div className="panel-header">
            <h2 className="text-sm font-semibold">Network</h2>
          </div>
          <div className="panel-body space-y-4">
            <p className="text-sm text-[var(--muted)]">
              Asset registry, wallet passphrase, and explorer links.
            </p>
            <div className="seg-group max-w-xs">
              {(["testnet", "mainnet"] as Network[]).map((n) => (
                <button
                  key={n}
                  type="button"
                  className="seg-btn capitalize"
                  data-active={settings.network === n}
                  onClick={() => update({ network: n })}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>
        </section>

        <section className="panel" data-tour="settings-api">
          <div className="panel-header">
            <h2 className="text-sm font-semibold">Intent API</h2>
          </div>
          <div className="panel-body space-y-4">
            <p className="text-sm text-[var(--muted)]">
              Base URL for quotes, auctions, and inventory.
            </p>
            <div>
              <label className="field-label" htmlFor="api-url">
                Endpoint
              </label>
              <input
                id="api-url"
                type="text"
                value={settings.apiUrl}
                onChange={(e) => update({ apiUrl: e.target.value })}
                className="field-input mono text-sm"
              />
            </div>
          </div>
        </section>

        <section className="panel lg:col-span-2" data-tour="settings-expert">
          <div className="flex items-center justify-between gap-4 px-5 py-4">
            <div>
              <h2 className="text-sm font-semibold">Expert mode (demo only)</h2>
              <p className="mt-1 text-sm text-[var(--muted)]">
                Demo only — skips wallet signing and opens auctions with signature
                &quot;demo&quot; (testnet API with DEMO_MODE). Not for production or E2E proofs.
              </p>
            </div>
            <button
              type="button"
              onClick={() => update({ expertMode: !settings.expertMode })}
              className={`relative h-7 w-12 shrink-0 rounded-full transition ${
                settings.expertMode ? "bg-[var(--accent)]" : "bg-[var(--line-strong)]"
              }`}
              aria-pressed={settings.expertMode}
              aria-label="Toggle expert mode"
            >
              <span
                className={`absolute top-1 h-5 w-5 rounded-full bg-white transition ${
                  settings.expertMode ? "left-6" : "left-1"
                }`}
              />
            </button>
          </div>
        </section>

        <section className="panel lg:col-span-2" data-tour="settings-guide">
          <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
            <div>
              <h2 className="text-sm font-semibold">Getting started guide</h2>
              <p className="mt-1 text-sm text-[var(--muted)]">
                Walk through wallet connect, quotes, signing, and Order Flow Auctions.
              </p>
            </div>
            <button type="button" onClick={() => restart()} className="btn-outline min-h-11 px-4">
              {completed ? "Restart guide" : "Open guide"}
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
