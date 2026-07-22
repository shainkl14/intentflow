"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { IntentClient } from "@stellar-intent/sdk";
import { INTENT_API_URL } from "./constants";

export type Network = "testnet" | "mainnet";

export interface Settings {
  /** Slippage tolerance in basis points (50 = 0.5%). */
  slippageBps: number;
  /** Intent auction duration in seconds. */
  auctionDurationSec: number;
  /** Intent API base URL. */
  apiUrl: string;
  network: Network;
  /** Skip confirmation dialogs. */
  expertMode: boolean;
}

const DEFAULTS: Settings = {
  slippageBps: 50,
  auctionDurationSec: 6,
  apiUrl: INTENT_API_URL,
  network: "testnet",
  expertMode: false,
};

const STORAGE_KEY = "sis.settings.v1";

interface SettingsCtx {
  settings: Settings;
  update: (patch: Partial<Settings>) => void;
  reset: () => void;
}

const Ctx = createContext<SettingsCtx | null>(null);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Settings>(DEFAULTS);

  // Hydrate from localStorage after mount (avoids SSR mismatch).
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) setSettings({ ...DEFAULTS, ...JSON.parse(raw) });
    } catch {
      /* ignore malformed storage */
    }
  }, []);

  const update = useCallback((patch: Partial<Settings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        /* storage may be unavailable */
      }
      return next;
    });
  }, []);

  const reset = useCallback(() => {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      /* ignore */
    }
    setSettings(DEFAULTS);
  }, []);

  const value = useMemo(() => ({ settings, update, reset }), [settings, update, reset]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSettings(): SettingsCtx {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useSettings must be used within SettingsProvider");
  return ctx;
}

/** Memoized IntentClient bound to the current API URL setting. */
export function useIntentClient(): IntentClient {
  const { settings } = useSettings();
  return useMemo(() => new IntentClient({ baseUrl: settings.apiUrl }), [settings.apiUrl]);
}
