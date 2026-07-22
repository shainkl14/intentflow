"use client";

import { useCallback, useEffect, useState } from "react";

export interface IntentRecord {
  intentHash: string;
  createdAt: number;
  direction: string;
  amountIn: string;
  minOut: string;
  status: "open" | "closed" | "error";
  winner?: string | null;
  detail?: string;
}

const KEY = "sis.intents.v1";

function read(): IntentRecord[] {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as IntentRecord[]) : [];
  } catch {
    return [];
  }
}

function write(records: IntentRecord[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(records));
  } catch {
    /* ignore */
  }
  // Notify other hook instances in the same tab.
  window.dispatchEvent(new Event("sis:intents"));
}

/** Reactive access to the locally-stored intent auction history. */
export function useIntentHistory() {
  const [records, setRecords] = useState<IntentRecord[]>([]);

  useEffect(() => {
    const sync = () => setRecords(read());
    sync();
    window.addEventListener("sis:intents", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("sis:intents", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const add = useCallback((rec: IntentRecord) => {
    write([rec, ...read().filter((r) => r.intentHash !== rec.intentHash)].slice(0, 50));
  }, []);

  const patch = useCallback((intentHash: string, patch: Partial<IntentRecord>) => {
    write(read().map((r) => (r.intentHash === intentHash ? { ...r, ...patch } : r)));
  }, []);

  const clear = useCallback(() => write([]), []);

  return { records, add, patch, clear };
}
