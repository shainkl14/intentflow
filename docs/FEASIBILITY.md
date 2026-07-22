# Feasibility Analysis

## Verdict

**Medium-High** feasibility for aggregator + intent layer. **Medium** for full competitive solver network with OFA.

The problem is real: liquidity is fragmented between native SDEX, protocol AMMs, and Soroban DEXs. An intent-centric solver network fits Stellar's composable auth model and reduced MEV environment.

## Critical protocol constraint

Classic operations (`path_payment_strict_*`, `manageOffer`, etc.) and Soroban `InvokeHostFunctionOp` **cannot coexist in one transaction**. Soroban contracts also **cannot invoke SDEX**.

| Route type | Atomic? | Mechanism |
|------------|---------|-----------|
| SDEX-only | Yes | Single classic tx with path payment |
| Soroban-only | Yes | Single invoke via router contract |
| SDEX + Soroban | No | Solver inventory or sequential txs |

This is why solvers matter: they internalize cross-venue liquidity with capital, similar to Ethereum fillers.

## Competitive landscape

| Project | Scope | Gap |
|---------|-------|-----|
| Soroswap Aggregator | Soroban AMMs only | No SDEX, no intents |
| StellarRoute | SDEX + Soroban (early OSS) | No intent/OFA |
| WOWMAX | Soroban plan executor | SDEX off-contract, not intent-centric |
| Horizon path payments | SDEX only | No Soroban matrix |

**Wedge:** First Stellar-native intent protocol with open solver competition and unified SDEX + Soroban price discovery.

## MEV / OFA framing

Stellar reduces sandwich MEV via pseudo-random transaction apply-order and lack of validator block rewards. Solvers compete on **spread, speed, and capital efficiency** — not mempool ordering. OFA on Stellar is about **price discovery across fragmented liquidity**, not Ethereum-style MEV protection.

## Risks

| Risk | Severity | Mitigation |
|------|----------|------------|
| Cannot atomically mix SDEX + Soroban | High | Solver inventory; MVP restricts to single-env atomic routes |
| Soroswap API incumbent | Medium | Differentiate on SDEX; optionally consume Soroswap as one source |
| Indexer complexity (stableswap curves) | Medium | Start with 2-asset volatile pools |
| Solver cold-start | Medium | Reference solver + self-execution fallback |
| Low DeFi volume | Medium | Position for RWA/payments growth |

## Success criteria

**Phase 1:** Quote for USDC→XLM beating SDEX-only and single-AMM; documented execution plan; one testnet atomic swap.

**Phase 2:** User signs intent once; solver fills; quote latency under 500ms.

**Phase 3:** OFA auction with hybrid inventory module.

## References

- [Stellar composable auth](https://stellar.org/blog/foundation-news/stellars-composable-auth-model)
- [Soroswap aggregator (no SDEX)](https://docs.soroswap.finance/additional-resources/01-concepts/aggregator)
- [Operations & transactions](https://developers.stellar.org/docs/learn/fundamentals/transactions/operations-and-transactions)
- [Smart contract SDEX limitation](https://developers.stellar.org/docs/build/smart-contracts/overview)
