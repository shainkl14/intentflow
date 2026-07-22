# Intent Specification

Version: `1.0.0`

## Overview

A swap intent is a signed message declaring desired trade parameters. Solvers compete to fill intents at the best price. Settlement occurs via Soroban Reactor (Soroban routes) or classic path payment (SDEX routes).

## Intent types

| Type | Field | Description |
|------|-------|-------------|
| `EXACT_IN` | `amount_in` | Fixed input; minimum output required |
| `EXACT_OUT` | `amount_out` | Fixed output; maximum input allowed |

## Schema

```typescript
interface SwapIntent {
  version: "1.0.0";
  chain_id: "stellar:testnet" | "stellar:mainnet";
  signer: string;           // G... or C... address
  token_in: AssetRef;
  token_out: AssetRef;
  trade_type: "EXACT_IN" | "EXACT_OUT";
  amount_in?: string;       // stroops / i128 string, EXACT_IN only
  amount_out?: string;      // stroops / i128 string, EXACT_OUT only
  min_amount_out?: string;  // slippage bound (EXACT_IN)
  max_amount_in?: string;   // slippage bound (EXACT_OUT)
  deadline: number;         // Unix timestamp seconds
  nonce: string;            // unique per signer (hex 32 bytes)
  recipient?: string;       // defaults to signer
  // OFA extensions (Phase 3)
  auction_start?: number;
  auction_duration_sec?: number;
  exclusive_solver?: string;
  decay_bps_per_sec?: number;
}

interface AssetRef {
  type: "native" | "classic" | "contract";
  code?: string;            // classic: USDC
  issuer?: string;          // classic: G...
  contract_id?: string;     // Soroban SAC or token: C...
}
```

## Signing

### Off-chain intent (Phase 2+)

1. Canonical JSON serialization (sorted keys, no whitespace)
2. SHA-256 hash of UTF-8 bytes
3. Sign hash with Stellar ed25519 key (same as transaction signing)
4. Envelope:

```typescript
interface SignedIntent {
  intent: SwapIntent;
  intent_hash: string;      // hex sha256
  signature: string;        // hex ed25519 (64 bytes)
  public_key: string;       // signer G...
}
```

### Soroban composable auth (on-chain fill)

For Reactor settlement, the signer's `SorobanAuthorizationEntry` covers:
- `reactor.fill(intent_hash, min_out, deadline)`
- Nested `token_in.transfer(signer, reactor, amount_in)`

Solver bundles auth entry + fill invocation in one Soroban transaction.

## Validation rules

1. `deadline` must be in the future at submission
2. `nonce` must not have been consumed (tracked on-chain in Reactor)
3. `min_amount_out` / `max_amount_in` must be positive
4. `signer` must match signature public key
5. For `EXACT_IN`: `amount_in` required; `min_amount_out` required
6. For `EXACT_OUT`: `amount_out` required; `max_amount_in` required

## Solver bid format

```typescript
interface SolverBid {
  solver_id: string;
  intent_hash: string;
  amount_out: string;       // promised output (EXACT_IN)
  amount_in?: string;      // promised input (EXACT_OUT)
  route: RoutePlan;
  execution_env: "classic" | "soroban" | "hybrid";
  inventory_required: boolean;
  valid_until: number;
  signature: string;        // solver signs bid
}
```

## Nonce consumption

Reactor stores `DataKey::NonceConsumed(signer, nonce) -> bool`. Once filled or cancelled, nonce cannot be reused.

## Error codes (Reactor)

| Code | Name | Description |
|------|------|-------------|
| 1 | NotInitialized | Reactor not configured |
| 2 | IntentExpired | Past deadline |
| 3 | NonceConsumed | Replay |
| 4 | SlippageExceeded | Output below min |
| 5 | InvalidAmount | Zero or negative |
| 6 | Unauthorized | Missing auth |
| 7 | InvalidIntentHash | Hash mismatch |
