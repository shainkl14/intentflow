export type OnboardingStepId =
  | "wallet"
  | "api"
  | "quote"
  | "sign"
  | "track";

export interface OnboardingStep {
  id: OnboardingStepId;
  title: string;
  body: string;
  href: string;
}

export const ONBOARDING_STORAGE_KEY = "intentflow_onboard_v1";

export const ONBOARDING_STEPS: OnboardingStep[] = [
  {
    id: "wallet",
    title: "Connect your wallet",
    body: "IntentFlow uses Stellar Wallets Kit (Freighter by default). Connect on Testnet before signing swap intents.",
    href: "/swap",
  },
  {
    id: "api",
    title: "Confirm Intent API",
    body: "Check Network health so quotes and auctions can reach the Intent API. Default local endpoint is :8787.",
    href: "/network",
  },
  {
    id: "quote",
    title: "Request a quote",
    body: "On Swap, pick assets and amount. Pathfinder compares SDEX-only, Soroban-only, and hybrid routes side by side.",
    href: "/swap",
  },
  {
    id: "sign",
    title: "Sign & open auction",
    body: "Sign the canonical intent hash. An Order Flow Auction opens; solvers compete on spread and speed. Expert mode in Settings skips signing for demos.",
    href: "/swap",
  },
  {
    id: "track",
    title: "Track settlement",
    body: "Watch live auctions and fills on the Intents page. Close an auction when ready to pick the winning bid.",
    href: "/intents",
  },
];
