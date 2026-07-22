"use client";

import { useState } from "react";
import { useWallet } from "@/lib/wallets";

function short(addr: string) {
  return `${addr.slice(0, 4)}…${addr.slice(-4)}`;
}

export function WalletButton() {
  const { address, connect, connecting, disconnect, endpoints } = useWallet();
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  if (!address) {
    return (
      <button
        type="button"
        onClick={() => void connect()}
        disabled={connecting}
        className="btn-accent h-9 px-4 disabled:opacity-50"
      >
        {connecting ? "Connecting…" : "Connect wallet"}
      </button>
    );
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="btn-outline flex h-9 items-center gap-2 px-3"
      >
        <span className="h-1.5 w-1.5 rounded-full bg-[var(--success)]" />
        <span className="mono text-xs font-medium">{short(address)}</span>
      </button>
      {open && (
        <>
          <button
            type="button"
            className="fixed inset-0 z-40 cursor-default"
            aria-label="Close menu"
            onClick={() => setOpen(false)}
          />
          <div className="panel absolute right-0 z-50 mt-2 w-56 overflow-hidden py-1 shadow-sm">
            <button
              type="button"
              className="btn-ghost w-full justify-start px-3 py-2 text-left"
              onClick={() => {
                void navigator.clipboard.writeText(address);
                setCopied(true);
                setTimeout(() => setCopied(false), 1200);
              }}
            >
              {copied ? "Copied" : "Copy address"}
            </button>
            <a
              href={`${endpoints.explorerBase}/account/${address}`}
              target="_blank"
              rel="noreferrer"
              className="btn-ghost w-full justify-start px-3 py-2 text-left"
            >
              View on explorer
            </a>
            <button
              type="button"
              className="btn-ghost w-full justify-start px-3 py-2 text-left text-[var(--danger)]"
              onClick={() => {
                void disconnect();
                setOpen(false);
              }}
            >
              Disconnect
            </button>
          </div>
        </>
      )}
    </div>
  );
}
