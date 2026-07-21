"use client";

import { useCallback, useEffect, useState } from "react";
import type { HealthResponse } from "@stellar-intent/sdk";
import { PageHeader } from "@/components/PageHeader";
import { getNetworkEndpoints } from "@/lib/constants";
import { useIntentClient, useSettings } from "@/lib/settings";

export default function NetworkPage() {
  const client = useIntentClient();
  const { settings } = useSettings();
  const endpoints = getNetworkEndpoints(settings.network);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  const ping = useCallback(async () => {
    setChecking(true);
    setError(null);
    try {
      setHealth(await client.health());
    } catch (e) {
      setHealth(null);
      setError(String(e));
    } finally {
      setChecking(false);
    }
  }, [client]);

  useEffect(() => {
    void ping();
  }, [ping]);

  const online = health?.ok;

  const rows: Array<[string, string]> = [
    ["Intent API", settings.apiUrl],
    ["API network", health?.network ?? "—"],
    ["UI network", settings.network],
    ["Soroban RPC", endpoints.rpcUrl],
    ["Horizon", endpoints.horizonUrl],
    ["Explorer", endpoints.explorerBase],
    ["Liquidity edges", health ? String(health.edges) : "—"],
    [
      "Graph updated",
      health?.updated_at ? new Date(health.updated_at).toLocaleString() : "—",
    ],
  ];

  return (
    <div>
      <PageHeader
        eyebrow="System"
        title="Network"
        description="Intent API status and Stellar endpoints used by this workspace."
        tourId="network-header"
        actions={
          <button
            type="button"
            onClick={() => void ping()}
            className="btn-outline h-9 px-4"
            data-tour="network-ping"
          >
            {checking ? "Pinging…" : "Ping"}
          </button>
        }
      />

      <div
        className="mb-6 panel flex items-center gap-4 px-5 py-5"
        data-tour="network-health"
      >
        <span
          className={`h-2.5 w-2.5 shrink-0 rounded-full ${
            online ? "bg-[var(--success)]" : "bg-[var(--danger)]"
          }`}
        />
        <div>
          <p className="text-sm font-semibold text-[var(--ink)]">
            {online ? "Intent API online" : "Intent API unreachable"}
          </p>
          <p className="mt-0.5 text-sm text-[var(--muted)]">
            {online
              ? `${health?.edges ?? 0} liquidity edges indexed`
              : (error ?? "No response")}
          </p>
        </div>
      </div>

      <div className="panel overflow-hidden" data-tour="network-table">
        <table className="w-full text-left text-sm">
          <tbody className="divide-y divide-[var(--line)]">
            {rows.map(([label, val]) => (
              <tr key={label}>
                <th className="w-40 px-5 py-3.5 text-xs font-bold uppercase tracking-[0.08em] text-[var(--muted)]">
                  {label}
                </th>
                <td className="mono break-all px-5 py-3.5 text-xs text-[var(--ink-soft)]">
                  {val}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
