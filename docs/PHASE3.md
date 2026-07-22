# Phase 3 (deferred)

Do **not** start this until L4 `npm run test:e2e:testnet` is green for at least a week of nightlies.

## Scope (explicitly out of Phase 1–2)

- Real hybrid inventory warehouse + sequential SDEX↔Soroban hedge
- Multi-solver competitive bidding in CI (second bidder)
- Classic SDEX-only atomic settle backend (path payment)
- Playwright UI regression suite
- Mainnet deployment

## Entry criteria

1. IntentReactor deployed; `REACTOR_ID` recorded in `deployments/TESTNET.md`
2. `test:e2e:testnet` proves quote → SEP-53 → OFA → fill → ledger confirm
3. Negative paths covered (bad sig, expired, insufficient inventory)

## Suggested first Phase 3 tickets

1. Warehouse module: track solver balances on classic + SAC; rebalance jobs
2. Hybrid route executor: user fill atomic from inventory; async hedge
3. Second reference solver with different `SOLVER_ID` in docker-compose
4. Optional Playwright: connect wallet mock → quote → intent status
