"use client";

import { useCallback, useEffect, useState } from "react";

export const TOUR_STORAGE_KEY = "intentflow_tour_v2";

export interface TourState {
  completed: boolean;
  dismissedAt?: string;
}

const DEFAULT: TourState = { completed: false };

function readState(): TourState {
  if (typeof window === "undefined") return DEFAULT;
  try {
    const raw = localStorage.getItem(TOUR_STORAGE_KEY);
    if (!raw) return DEFAULT;
    return { ...DEFAULT, ...JSON.parse(raw) } as TourState;
  } catch {
    return DEFAULT;
  }
}

function writeState(next: TourState) {
  localStorage.setItem(TOUR_STORAGE_KEY, JSON.stringify(next));
}

export function useTour() {
  const [state, setState] = useState<TourState>(DEFAULT);
  const [run, setRun] = useState(false);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    const stored = readState();
    setState(stored);
    setHydrated(true);

    const params = new URLSearchParams(window.location.search);
    if (params.get("onboard") === "1") {
      setRun(true);
      return;
    }
    if (!stored.completed) {
      setRun(true);
    }
  }, []);

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.source !== window) return;
      const type = e.data?.type;
      if (
        type === "INTENTFLOW_OPEN_ONBOARDING" ||
        type === "INTENTFLOW_REQUEST_ONBOARDING"
      ) {
        setRun(true);
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  const persist = useCallback((next: TourState) => {
    setState(next);
    writeState(next);
  }, []);

  const complete = useCallback(() => {
    persist({
      completed: true,
      dismissedAt: new Date().toISOString(),
    });
    setRun(false);
  }, [persist]);

  const skip = useCallback(() => {
    persist({
      completed: true,
      dismissedAt: new Date().toISOString(),
    });
    setRun(false);
  }, [persist]);

  const restart = useCallback(() => {
    persist({ completed: false });
    setRun(true);
  }, [persist]);

  return {
    hydrated,
    run,
    setRun,
    completed: state.completed,
    complete,
    skip,
    restart,
    openTour: () => setRun(true),
  };
}
