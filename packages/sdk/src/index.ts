import type {
  AuctionState,
  QuoteResponse,
  SignedIntent,
  SolverBid,
} from "@stellar-intent/shared";

export interface IntentClientConfig {
  baseUrl: string;
}

export interface HealthResponse {
  ok: boolean;
  network?: string;
  edges: number;
  updated_at?: number;
}

export class IntentClient {
  private baseUrl: string;

  constructor(config: IntentClientConfig) {
    this.baseUrl = config.baseUrl.replace(/\/$/, "");
  }

  private async json<T>(res: Response): Promise<T> {
    if (!res.ok) {
      const body = await res.text();
      throw new Error(body || `${res.status} ${res.statusText}`);
    }
    return res.json() as Promise<T>;
  }

  async health(): Promise<HealthResponse> {
    const res = await fetch(`${this.baseUrl}/health`);
    return this.json<HealthResponse>(res);
  }

  async quote(params: {
    token_in: string;
    token_out: string;
    amount_human?: string;
    amount?: string;
    source_account?: string;
  }): Promise<QuoteResponse> {
    const res = await fetch(`${this.baseUrl}/api/v1/quote`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(params),
    });
    return this.json<QuoteResponse>(res);
  }

  async submitIntent(signed: SignedIntent): Promise<{ auction: AuctionState }> {
    const res = await fetch(`${this.baseUrl}/api/v1/intents`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(signed),
    });
    return this.json<{ auction: AuctionState }>(res);
  }

  async getAuction(intentHash: string): Promise<{ auction: AuctionState }> {
    const res = await fetch(`${this.baseUrl}/api/v1/intents/${intentHash}`);
    return this.json<{ auction: AuctionState }>(res);
  }

  async listAuctions(status?: AuctionState["status"]): Promise<{
    auctions: AuctionState[];
  }> {
    const q = status ? `?status=${encodeURIComponent(status)}` : "";
    const res = await fetch(`${this.baseUrl}/api/v1/auctions${q}`);
    return this.json<{ auctions: AuctionState[] }>(res);
  }

  async submitBid(
    intentHash: string,
    bid: SolverBid,
  ): Promise<{ auction: AuctionState }> {
    const res = await fetch(`${this.baseUrl}/api/v1/intents/${intentHash}/bids`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(bid),
    });
    return this.json<{ auction: AuctionState }>(res);
  }

  async closeAuction(intentHash: string): Promise<{ auction: AuctionState }> {
    const res = await fetch(`${this.baseUrl}/api/v1/intents/${intentHash}/close`, {
      method: "POST",
    });
    return this.json<{ auction: AuctionState }>(res);
  }

  async markFilled(intentHash: string): Promise<{ status: string }> {
    const res = await fetch(`${this.baseUrl}/api/v1/intents/${intentHash}/fill`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    return this.json<{ status: string }>(res);
  }

  async reportFill(
    intentHash: string,
    body: { tx_hash: string; amount_out?: string },
  ): Promise<{ status: string; tx_hash?: string }> {
    const res = await fetch(`${this.baseUrl}/api/v1/intents/${intentHash}/fill`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    return this.json(res);
  }

  async reportFail(
    intentHash: string,
    reason: string,
  ): Promise<{ status: string }> {
    const res = await fetch(`${this.baseUrl}/api/v1/intents/${intentHash}/fail`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason }),
    });
    return this.json(res);
  }

  async getInventory(): Promise<{
    positions: Array<{ asset_id: string; balance: string; reserved: string }>;
  }> {
    const res = await fetch(`${this.baseUrl}/api/v1/inventory`);
    return this.json(res);
  }

  async demoStatus(): Promise<{
    live_demo: boolean;
    reactor_id: string | null;
    token_in: string | null;
    token_out: string | null;
    demo_user: string | null;
    demo_solver: string | null;
    settle_ready: boolean;
    network: string;
    explorer_base: string;
  }> {
    const res = await fetch(`${this.baseUrl}/api/v1/demo/status`);
    return this.json(res);
  }

  async demoSettle(intentHash: string): Promise<{
    status: string;
    tx_hash?: string;
    amount_out?: string;
    dry_run?: boolean;
    explorer?: string;
    reactor_id?: string;
    invocations?: Array<{
      step: number;
      contract: string;
      method: string;
      args: Record<string, unknown>;
      status: string;
    }>;
    auction?: AuctionState;
    error?: string;
  }> {
    const res = await fetch(
      `${this.baseUrl}/api/v1/intents/${intentHash}/demo-settle`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      },
    );
    return this.json(res);
  }
}

export type { AuctionState, QuoteResponse, SignedIntent, SolverBid };
export { IntentClient as default };
