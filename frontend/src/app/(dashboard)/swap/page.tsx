import { PageHeader } from "@/components/PageHeader";
import { SwapPanel } from "@/components/SwapPanel";

export default function SwapPage() {
  return (
    <div>
      <PageHeader
        eyebrow="Trade"
        title="Swap"
        description="Compare SDEX and Soroban routes, then sign a swap intent for solver competition via Order Flow Auction."
        tourId="swap-header"
      />
      <SwapPanel />
    </div>
  );
}
