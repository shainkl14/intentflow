

# IntentFlow

**Intent-centric swap routing across Stellar's fragmented liquidity.**

IntentFlow unifies price discovery across native SDEX order books, protocol AMMs, and Soroban DEXs (Soroswap, Phoenix, Aquarius). Users sign swap intents once; competing solvers bid via Order Flow Auction (OFA) to deliver the best execution path — classic, Soroban, or hybrid.

## What it does

Liquidity on Stellar is split across venues. Users manually hunting for best execution face high friction. Soroswap's aggregator covers Soroban AMMs only — not the native order book.

IntentFlow addresses this with:

1. **Indexer** — unified liquidity graph from Horizon (SDEX) + Soroban pool state
2. **Pathfinder** — matrix routing with `classic` | `soroban` | `hybrid` execution tags
3. **Intent API** — signed swap intents + Order Flow Auction (OFA) for solver competition
4. **IntentReactor** — Soroban contract validating intents via composable auth
5. **Reference solver** — fills atomic Soroban routes; warehouses inventory for hybrid routes


### Protocol constraint

Classic SDEX operations and Soroban `InvokeHostFunctionOp` **cannot coexist in one transaction**. Cross-venue routes require solver inventory or sequential settlement. See [docs/FEASIBILITY.md](docs/FEASIBILITY.md).

---

## Architecture

```mermaid
flowchart TB
  subgraph client [Client Layer]
    UI["Frontend (Next.js :3001)"]
    SDK["TypeScript SDK"]
  end

  subgraph backend [Backend Layer]
    API["Intent API (:8787)"]
    IDX["Indexer"]
    PF["Pathfinder"]
    OFA["Order Flow Auction"]
    SOL["Reference Solver"]
  end

  subgraph venues [Liquidity Venues]
    SDEX["Horizon SDEX"]
    Soro["Soroswap"]
    Phx["Phoenix"]
    Aqua["Aquarius"]
  end

  subgraph chain [Stellar Testnet]
    Reactor["IntentReactor Soroban Contract"]
    SAC["SAC Tokens (XLM, USDC)"]
  end

  UI --> API
  SDK --> API
  API --> IDX
  API --> PF
  API --> OFA
  IDX --> SDEX
  IDX --> Soro
  IDX --> Phx
  IDX --> Aqua
  PF --> IDX
  OFA --> SOL
  SOL -->|"fill()"| Reactor
  Reactor --> SAC
```



### Request lifecycle

```
Quote → Sign Intent → OFA Auction → Solver Bid → Fill → Settlement
```

1. **Pathfinder** builds a liquidity graph and returns `sdex_only`, `soroban_only`, and `best_combined` quotes
2. User signs a canonical swap intent (see [docs/INTENT_SPEC.md](docs/INTENT_SPEC.md))
3. **OFA** opens an auction window; solvers compete on spread, speed, and capital efficiency
4. Winning solver executes atomically (single-env) or via inventory (hybrid)
5. **IntentReactor** validates intent hash, nonce, deadline, and slippage on-chain

### Execution environments


| Route type     | Atomic? | Mechanism                           |
| -------------- | ------- | ----------------------------------- |
| SDEX-only      | Yes     | Single classic tx with path payment |
| Soroban-only   | Yes     | Single invoke via router / reactor  |
| SDEX + Soroban | No      | Solver inventory or sequential txs  |


### Components


| Component            | Path                        | Responsibility                                |
| -------------------- | --------------------------- | --------------------------------------------- |
| **Indexer**          | `packages/indexer/`         | Horizon + Soroban liquidity sync              |
| **Pathfinder**       | `packages/pathfinder/`      | Route search and quote generation             |
| **Settlement**       | `packages/settlement/`      | IntentReactor fill submit (or dry-run)        |
| **Intent API**       | `packages/intent-api/`      | REST API: quotes, intents, OFA                |
| **SDK**              | `packages/sdk/`             | TypeScript client for integrators             |
| **IntentReactor**    | `contracts/reactor/`        | Soroban intent settlement via composable auth |
| **Reference solver** | `solvers/reference-solver/` | OFA bids + settle + report fill               |
| **Frontend**         | `frontend/`                 | Quote comparison and intent signing UI        |


---

## Testnet deployment

### IntentReactor contract

> **Not yet deployed to testnet.** Build locally and deploy with the Stellar CLI:

```bash
cd contracts
stellar contract build --package intent_reactor
stellar contract deploy \
  --wasm target/wasm32v1-none/release/intent_reactor.wasm \
  --source-account YOUR_KEY \
  --network testnet
```

After deploy, set the contract ID in `.env` and `NEXT_PUBLIC_REACTOR_ID` in the frontend.

**Contract entrypoints:**

- `init(admin, token_in, token_out)` — one-time setup
- `fill(user, solver, intent_hash, nonce, amount_in, min_amount_out, deadline_ledger)` — atomic settlement
- `is_nonce_used(user, nonce)` — replay protection

### Reference assets (testnet)


| Asset                 | Contract / Issuer ID                                       |
| --------------------- | ---------------------------------------------------------- |
| XLM (SAC)             | `CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC` |
| USDC (SAC)            | `CBBHRKEP5M3NUDRISGLJKGHDHX3DA2CN2AZBQY6WLVUJ7VNLGSKBDUCM` |
| USDC (classic issuer) | `GA5ZSEJYB37JRC5AVABIQKCNSV6TR2NBHRY4VW4HOXK4NDT5MYQU64FF` |


### External venue contracts (testnet)


| Venue    | Reference                                                                                                    |
| -------- | ------------------------------------------------------------------------------------------------------------ |
| Soroswap | [testnet.contracts.json](https://raw.githubusercontent.com/soroswap/core/main/public/testnet.contracts.json) |
| Phoenix  | Factory `CB4SVAWJA6TSRNOJZ7W2AWFW46D5VR4ZMFZKDIKXEINZCZEGZCJZCKMI`                                           |


### Network


| Setting     | Value                                 |
| ----------- | ------------------------------------- |
| Network     | `testnet`                             |
| Soroban RPC | `https://soroban-testnet.stellar.org` |
| Horizon     | `https://horizon-testnet.stellar.org` |
| Passphrase  | `Test SDF Network ; September 2015`   |
| Intent API  | `http://localhost:8787`               |
| Frontend    | `http://localhost:3001`               |


---

## Quick start — live demo (recommended)

```bash
npm install
npm run contract:build
npm run demo:bootstrap          # deploy reactor + write .env (once)
npm run demo:fund               # mint DEMOIN/DEMOOUT inventory
npm run build
npm run dev                     # API :8787 + solver + frontend :3001
```

Open http://localhost:3001/swap

1. **Get quotes** — Pathfinder shows SDEX / Soroban / best  
2. **Sign · OFA · Settle on-chain** — opens auction, solver bids, then invokes `IntentReactor.fill` on testnet  
3. Watch the **Live demo process** timeline + **Soroban invocations** panel  
4. Click the tx link on [StellarExpert](https://stellar.expert)

Reactor (testnet): `CDM7NXQ7I6TWZBFBO7RELBW3NGWTL62DB5PL4WSKXNAX3RS2ZDXC4UVJ`

```bash
# Or individually
npm run dev:api
npm run dev:solver
npm run dev:frontend

# Verify OFA loop / on-chain settle
npm run smoke
npm run demo:settle-smoke
```

Frontend Live Demo mode is on when `NEXT_PUBLIC_LIVE_DEMO=true` (set by bootstrap). Expert mode skips wallet signing for the presenter path.

### Build the reactor contract

```bash
npm run contract:build
```

### Environment variables

Copy `.env.example` to `.env`:


| Variable                     | Default                 | Description                                       |
| ---------------------------- | ----------------------- | ------------------------------------------------- |
| `STELLAR_NETWORK`            | `testnet`               | Network selection                                 |
| `DEMO_MODE`                  | `true`                  | Skip sig check for `signature: "demo"` on testnet |
| `PORT`                       | `8787`                  | Intent API listen port                            |
| `INTENT_API_URL`             | `http://localhost:8787` | Solver → API endpoint                             |
| `SOLVER_ID`                  | `reference-solver-1`    | Reference solver identity                         |
| `SOROSWAP_API_KEY`           | —                       | Optional Soroswap quote API key                   |
| `NEXT_PUBLIC_INTENT_API_URL` | `http://localhost:8787` | Frontend → API endpoint                           |


---

## Project layout

```
stellar-intent-solver/
├── docs/                    # Feasibility, intent spec, routing model, liquidity inventory
├── packages/
│   ├── shared/              # Types, asset registry, dual-map, constants
│   ├── indexer/             # Horizon + Soroban liquidity sync
│   ├── pathfinder/          # Route search and quote generation
│   ├── settlement/          # IntentReactor fill submit + dry-run
│   ├── intent-api/          # REST API: quotes, intents, OFA
│   └── sdk/                 # TypeScript client for integrators
├── contracts/reactor/       # IntentReactor Soroban contract
├── solvers/reference-solver/
├── scripts/                 # smoke, e2e-settle, reactor-health, deploy-reactor
└── frontend/                # Quote comparison UI
```

---

## Phased roadmap


| Phase | Status      | Deliverable                                                       |
| ----- | ----------- | ----------------------------------------------------------------- |
| 1     | Done (test) | Quotes with `source`/`executable`; SDEX classic dual-map; CI+smoke |
| 2     | In progress | Sign intent; solver settle via IntentReactor; `test:e2e:testnet`  |
| 3     | Deferred    | Hybrid inventory, multi-solver — see [docs/PHASE3.md](docs/PHASE3.md) |


### Test commands

```bash
npm test                 # unit + integration
npm run test:contract    # IntentReactor cargo tests
npm run smoke            # off-chain quote→OFA→close (API+solver up)
SMOKE_REQUIRE_SOLVER=1 npm run smoke
npm run test:e2e:testnet # full settle (requires funded keys + REACTOR_ID or SETTLE_DRY_RUN)
npm run reactor:health   # probe deployed reactor
```



---

## Docs

- [FEASIBILITY.md](docs/FEASIBILITY.md) — constraints, competitors, risks
- [INTENT_SPEC.md](docs/INTENT_SPEC.md) — signed intent format
- [ROUTING.md](docs/ROUTING.md) — graph model and execution environments
- [LIQUIDITY_SOURCES.md](docs/LIQUIDITY_SOURCES.md) — venue inventory

---

## Author

**Shaheen Abdul Jaleel** — [shainkl14@gmail.com](mailto:shainkl14@gmail.com)

---

## License

MIT