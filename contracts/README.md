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

## Test

```bash
cd contracts/reactor
cargo test
```
