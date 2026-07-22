import type { ReactNode } from "react";
import { SettingsProvider } from "@/lib/settings";
import { AppShell } from "@/components/AppShell";
import { TourProvider } from "@/components/tour/TourProvider";

export const dynamic = "force-dynamic";

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <SettingsProvider>
      <TourProvider>
        <AppShell>{children}</AppShell>
      </TourProvider>
    </SettingsProvider>
  );
}
