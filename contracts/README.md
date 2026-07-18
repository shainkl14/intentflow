# IntentReactor Soroban Contract

Validates swap intents and settles via composable auth.

## Build

```bash
cd contracts
stellar contract build --package intent_reactor
```

## Entrypoints

- `init(admin, token_in, token_out)` — one-time setup
- `fill(user, solver, intent_hash, nonce, amount_in, min_amount_out, deadline_ledger)` — atomic settlement
- `is_nonce_used(user, nonce)` — replay protection
- `configure_emergency_reserve(admin, beneficiary, token)` — admin sets a one-time 50 XLM fallback reserve
- `redeem_emergency_reserve(beneficiary)` — beneficiary-only redemption (50 XLM)
- `get_emergency_beneficiary()`, `get_emergency_token()`, `get_emergency_reserve_amount()`, `is_emergency_redeemed()` — read-only

## Test

```bash
cd contracts/reactor
cargo test
```
