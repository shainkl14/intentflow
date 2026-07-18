"use client";

import { createContext, useContext, type ReactNode } from "react";
import { useOnboarding } from "@/hooks/useOnboarding";
import { OnboardingModal } from "./OnboardingModal";

type OnboardingApi = ReturnType<typeof useOnboarding>;

const OnboardingContext = createContext<OnboardingApi | null>(null);

export function OnboardingProvider({ children }: { children: ReactNode }) {
  const api = useOnboarding();

  return (
    <OnboardingContext.Provider value={api}>
      {children}
      {api.hydrated && (
        <OnboardingModal
          open={api.open}
          step={api.step}
          stepIndex={api.stepIndex}
          total={api.total}
          onNext={api.next}
          onBack={api.back}
          onSkip={api.skip}
          onClose={api.closeWizard}
        />
      )}
    </OnboardingContext.Provider>
  );
}

export function useOnboardingContext() {
  const ctx = useContext(OnboardingContext);
  if (!ctx) {
    throw new Error("useOnboardingContext must be used within OnboardingProvider");
  }
  return ctx;
}
