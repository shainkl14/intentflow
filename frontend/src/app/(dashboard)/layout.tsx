import type { ReactNode } from "react";
import { SettingsProvider } from "@/lib/settings";
import { AppShell } from "@/components/AppShell";
import { OnboardingProvider } from "@/components/onboarding/OnboardingProvider";

export const dynamic = "force-dynamic";

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <SettingsProvider>
      <OnboardingProvider>
        <AppShell>{children}</AppShell>
      </OnboardingProvider>
    </SettingsProvider>
  );
}
