export type StellarNetwork = "testnet" | "mainnet";

export type ExecutionEnv = "classic" | "soroban" | "hybrid";

export type TradeType = "EXACT_IN" | "EXACT_OUT";

export interface AssetRef {
  type: "native" | "classic" | "contract";
  code?: string;
  issuer?: string;
  contract_id?: string;
  /** Canonical id for graph keys */
  id: string;
}

export interface RouteHop {
  venue: string;
  pool_or_path: string;
  token_in: string;
  token_out: string;
  amount_in: string;
  amount_out: string;
}

export interface RoutePlan {
  execution_env: ExecutionEnv;
  hops: RouteHop[];
  estimated_amount_out: string;
  estimated_amount_in?: string;
  price_impact_bps: number;
  inventory_required: boolean;
}

export type QuoteSource =
  | "horizon"
  | "soroswap_api"
  | "rpc_sim"
  | "synthetic"
  | "local_graph";

export interface QuoteResult {
  mode: "sdex_only" | "soroban_only" | "best_combined";
  route: RoutePlan;
  amount_in: string;
  amount_out: string;
  latency_ms: number;
  /** Where the quote price came from */
  source?: QuoteSource;
  /** False for synthetic/demo liquidity that cannot settle on-chain */
  executable?: boolean;
}

export interface SwapIntent {
  version: "1.0.0";
  chain_id: "stellar:testnet" | "stellar:mainnet";
  signer: string;
  token_in: AssetRef;
  token_out: AssetRef;
  trade_type: TradeType;
  amount_in?: string;
  amount_out?: string;
  min_amount_out?: string;
  max_amount_in?: string;
  deadline: number;
  nonce: string;
  recipient?: string;
  auction_start?: number;
  auction_duration_sec?: number;
  exclusive_solver?: string;
  decay_bps_per_sec?: number;
}

export interface SignedIntent {
  intent: SwapIntent;
  intent_hash: string;
  signature: string;
  public_key: string;
}

export interface SolverBid {
  solver_id: string;
  intent_hash: string;
  amount_out: string;
  amount_in?: string;
  route: RoutePlan;
  execution_env: ExecutionEnv;
  inventory_required: boolean;
  valid_until: number;
  signature: string;
}

/** In-memory Order Flow Auction state returned by the Intent API. */
export interface AuctionState {
  intent_hash: string;
  signed_intent: SignedIntent;
  bids: SolverBid[];
  winner: SolverBid | null;
  status: "open" | "closed" | "filled" | "expired" | "failed";
  opened_at: number;
  closes_at: number;
  tx_hash?: string;
  fill_amount_out?: string;
  fail_reason?: string;
}

/** Canonical quote response from POST /api/v1/quote */
export interface QuoteResponse {
  quotes: QuoteResult[];
  best: QuoteResult | null;
  amount_in: string;
  amount_in_human: string;
  token_in: string;
  token_out: string;
  latency_ms: number;
}

export interface LiquidityEdge {
  id: string;
  venue: string;
  execution_env: ExecutionEnv;
  token_a: string;
  token_b: string;
  reserve_a: bigint;
  reserve_b: bigint;
  fee_bps: number;
}

export interface LiquidityGraph {
  assets: Set<string>;
  edges: LiquidityEdge[];
  updated_at: number;
}

export * from "./network.js";
export * from "./assets.js";
export * from "./intent.js";
