# Stellar Intent Solver Network

Intent-centric swap routing across Stellar's fragmented liquidity: native SDEX order books, protocol AMMs, and Soroban DEXs (Soroswap, Phoenix, Aquarius).

## Problem

Liquidity on Stellar is split across venues. Users manually hunting for best execution face high friction. Soroswap's aggregator covers Soroban AMMs only — not the native order book.

## Solution

1. **Indexer** — unified liquidity graph from Horizon (SDEX) + Soroban pool state
2. **Pathfinder** — matrix routing with `classic` | `soroban` | `hybrid` execution tags
3. **Intent API** — signed swap intents + Order Flow Auction (OFA) for solver competition
4. **Reactor** — Soroban contract validating intents via composable auth
5. **Reference solver** — fills atomic Soroban routes; warehouses inventory for hybrid routes

## Quick start

```bash
# Install dependencies
npm install

# Local: API (:8787) + reference solver + frontend (:3001)
npm run dev

# Or individually
npm run dev:api
npm run dev:solver
npm run dev:frontend

# Docker (dev images)
docker compose up

# Verify OFA loop against a live API (+ solver)
npm run smoke
```

Frontend defaults to `http://localhost:8787`. Enable **Expert mode** in Settings to skip wallet signing (testnet demo signatures). Auction duration from Settings is honored; the UI waits for solver bids before closing.

## Project layout

```
stellar-intent-solver/
├── docs/           # Feasibility, intent spec, routing model, liquidity inventory
├── packages/
│   ├── shared/     # Types, asset registry, constants
│   ├── indexer/    # Horizon + Soroban liquidity sync
│   ├── pathfinder/ # Route search and quote generation
│   ├── intent-api/ # REST API: quotes, intents, OFA
│   └── sdk/        # TypeScript client for integrators
├── contracts/reactor/  # Soroban intent settlement
├── solvers/reference-solver/
└── frontend/       # Quote comparison UI
```

## Protocol constraint

Classic SDEX operations and Soroban `InvokeHostFunctionOp` **cannot coexist in one transaction**. Cross-venue routes require solver inventory or sequential settlement. See [docs/FEASIBILITY.md](docs/FEASIBILITY.md).

## Network

Default: **testnet**. Configure via `STELLAR_NETWORK=testnet|mainnet`.

## Docs

- [FEASIBILITY.md](docs/FEASIBILITY.md) — constraints, competitors, risks
- [INTENT_SPEC.md](docs/INTENT_SPEC.md) — signed intent format
- [ROUTING.md](docs/ROUTING.md) — graph model and execution environments
- [LIQUIDITY_SOURCES.md](docs/LIQUIDITY_SOURCES.md) — venue inventory

## Author

**Shaheen Abdul Jaleel** — [shainkl14@gmail.com](mailto:shainkl14@gmail.com)

## License

MIT
