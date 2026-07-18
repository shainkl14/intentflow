"use client";

import { useCallback, useEffect, useState } from "react";
import {
  ONBOARDING_STORAGE_KEY,
  ONBOARDING_STEPS,
  type OnboardingStepId,
} from "@/components/onboarding/steps";

export interface OnboardingState {
  completed: boolean;
  stepIndex: number;
  dismissedAt?: string;
}

const DEFAULT: OnboardingState = { completed: false, stepIndex: 0 };

function readState(): OnboardingState {
  if (typeof window === "undefined") return DEFAULT;
  try {
    const raw = localStorage.getItem(ONBOARDING_STORAGE_KEY);
    if (!raw) return DEFAULT;
    return { ...DEFAULT, ...JSON.parse(raw) } as OnboardingState;
  } catch {
    return DEFAULT;
  }
}

function writeState(next: OnboardingState) {
  localStorage.setItem(ONBOARDING_STORAGE_KEY, JSON.stringify(next));
}

export function useOnboarding() {
  const [state, setState] = useState<OnboardingState>(DEFAULT);
  const [open, setOpen] = useState(false);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    const stored = readState();
    setState(stored);
    setHydrated(true);

    const params = new URLSearchParams(window.location.search);
    if (params.get("onboard") === "1") {
      setOpen(true);
      return;
    }
    if (!stored.completed) {
      setOpen(true);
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
        setOpen(true);
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  const persist = useCallback((next: OnboardingState) => {
    setState(next);
    writeState(next);
  }, []);

  const step = ONBOARDING_STEPS[state.stepIndex] ?? ONBOARDING_STEPS[0];
  const total = ONBOARDING_STEPS.length;

  const next = useCallback(() => {
    if (state.stepIndex >= total - 1) {
      persist({
        completed: true,
        stepIndex: total - 1,
        dismissedAt: new Date().toISOString(),
      });
      setOpen(false);
      return;
    }
    persist({ ...state, stepIndex: state.stepIndex + 1 });
  }, [persist, state, total]);

  const back = useCallback(() => {
    if (state.stepIndex <= 0) return;
    persist({ ...state, stepIndex: state.stepIndex - 1 });
  }, [persist, state]);

  const goTo = useCallback(
    (id: OnboardingStepId) => {
      const idx = ONBOARDING_STEPS.findIndex((s) => s.id === id);
      if (idx >= 0) persist({ ...state, stepIndex: idx });
    },
    [persist, state],
  );

  const skip = useCallback(() => {
    persist({
      completed: true,
      stepIndex: state.stepIndex,
      dismissedAt: new Date().toISOString(),
    });
    setOpen(false);
  }, [persist, state.stepIndex]);

  const restart = useCallback(() => {
    persist({ completed: false, stepIndex: 0 });
    setOpen(true);
  }, [persist]);

  return {
    hydrated,
    open,
    state,
    step,
    stepIndex: state.stepIndex,
    total,
    completed: state.completed,
    next,
    back,
    goTo,
    skip,
    restart,
    openWizard: () => setOpen(true),
    closeWizard: () => setOpen(false),
  };
}
