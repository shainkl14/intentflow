/**
 * Canonical API response shapes captured from live smoke (`npm run smoke`).
 * Use these as the contract for UI rendering — keep SDK types in sync.
 */

export const FIXTURE_HEALTH = {
  ok: true,
  network: "testnet",
  edges: 23,
  updated_at: 1784184765980,
} as const;

export const FIXTURE_QUOTE = {
  latency_ms: 1037,
  amount_in: "100000000",
  amount_in_human: "10",
  token_in: "contract:CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC",
  token_out: "contract:CBBHRKEP5M3NUDRISGLJKGHDHX3DA2CN2AZBQY6WLVUJ7VNLGSKBDUCM",
  best: {
    mode: "best_combined" as const,
    amount_out: "19979933",
    amount_out_human: "1.9979933",
    route: {
      execution_env: "soroban" as const,
      hops: 1,
    },
  },
  quotes: [
    { mode: "soroban_only" as const, amount_out: "19979933", env: "soroban", hops: 1 },
    { mode: "best_combined" as const, amount_out: "19979933", env: "soroban", hops: 1 },
  ],
};

export const FIXTURE_AUCTION_OPEN = {
  intent_hash: "b4bf94d86d76ac64f037171df4a700f690870fbc36f923d46b2358e4fea1edf0",
  status: "open" as const,
  opened_at: 1784184787,
  closes_at: 1784184791,
  bids: [
    {
      solver_id: "reference-solver-1",
      amount_out: "20079832",
      amount_out_human: "2.0079832",
      execution_env: "soroban" as const,
    },
  ],
  winner: null,
};

export const FIXTURE_AUCTION_CLOSED = {
  ...FIXTURE_AUCTION_OPEN,
  status: "closed" as const,
  winner: {
    solver_id: "reference-solver-1",
    amount_out: "20079832",
    amount_out_human: "2.0079832",
    execution_env: "soroban" as const,
  },
};

export const FIXTURE_INVENTORY = {
  positions: [
    {
      asset_id: "contract:CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC",
      balance: "100000000000000",
      reserved: "0",
    },
    {
      asset_id: "contract:CBBHRKEP5M3NUDRISGLJKGHDHX3DA2CN2AZBQY6WLVUJ7VNLGSKBDUCM",
      balance: "50000000000000",
      reserved: "0",
    },
  ],
};
