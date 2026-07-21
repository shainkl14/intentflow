"use client";

import { useCallback, useEffect, useState } from "react";
import { stroopsToDecimal } from "@stellar-intent/shared";
import { PageHeader } from "@/components/PageHeader";
import { useIntentClient } from "@/lib/settings";

interface Position {
  asset_id: string;
  balance: string;
  reserved: string;
}

function fmt(raw: string) {
  try {
    return stroopsToDecimal(BigInt(raw));
  } catch {
    return raw;
  }
}

function shortAsset(id: string) {
  if (id.startsWith("contract:")) {
    const c = id.slice("contract:".length);
    return `${c.slice(0, 4)}…${c.slice(-4)}`;
  }
  return id;
}

export default function InventoryPage() {
  const client = useIntentClient();
  const [positions, setPositions] = useState<Position[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await client.getInventory();
      setPositions(res.positions ?? []);
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  }, [client]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div>
      <PageHeader
        eyebrow="Capital"
        title="Inventory"
        description="Seeded hybrid-route inventory tracked by the Intent API — used when solvers need warehouse capital."
        tourId="inventory-header"
        actions={
          <button
            type="button"
            onClick={() => void load()}
            className="btn-outline h-9 px-4"
            data-tour="inventory-refresh"
          >
            Refresh
          </button>
        }
      />

      {error && (
        <div className="mb-6 rounded-[var(--radius)] border border-[var(--danger)]/30 bg-[var(--danger-soft)] px-4 py-3 text-sm text-[var(--danger)]">
          Could not reach Intent API: {error}
        </div>
      )}

      <div data-tour="inventory-table">
        {loading ? (
          <div className="panel px-5 py-16 text-center text-sm text-[var(--muted)]">
            Loading inventory…
          </div>
        ) : positions.length === 0 && !error ? (
          <div className="panel px-5 py-16 text-center text-sm text-[var(--muted)]">
            No positions reported.
          </div>
        ) : (
          <div className="panel overflow-hidden">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--line)] bg-[var(--bg)] text-[0.7rem] font-bold uppercase tracking-[0.08em] text-[var(--muted)]">
                  <th className="px-5 py-3 font-bold">Asset</th>
                  <th className="px-5 py-3 font-bold">Balance</th>
                  <th className="px-5 py-3 font-bold">Reserved</th>
                  <th className="px-5 py-3 font-bold">Available</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)]">
                {positions.map((p) => {
                  let avail = "—";
                  try {
                    avail = stroopsToDecimal(BigInt(p.balance) - BigInt(p.reserved));
                  } catch {
                    /* keep dash */
                  }
                  return (
                    <tr key={p.asset_id} className="hover:bg-[var(--bg)]/60">
                      <td className="px-5 py-4">
                        <p className="font-semibold text-[var(--ink)]">{shortAsset(p.asset_id)}</p>
                        <p className="mono mt-0.5 max-w-[16rem] truncate text-[0.65rem] text-[var(--muted)]">
                          {p.asset_id}
                        </p>
                      </td>
                      <td className="mono px-5 py-4 font-medium">{fmt(p.balance)}</td>
                      <td className="mono px-5 py-4 text-[var(--muted)]">{fmt(p.reserved)}</td>
                      <td className="mono px-5 py-4 font-semibold text-[var(--accent)]">
                        {avail}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
