# Routing Model

## Liquidity graph

Nodes are assets. Edges are tradeable liquidity sources with marginal price functions.

```mermaid
flowchart TB
  subgraph nodes [Asset Nodes]
    XLM
    USDC
    EURC
  end
  subgraph classic [Classic Env]
    SDEX_XLM_USDC[SDEX XLM/USDC book]
    PathPay[path_payment multi-hop]
  end
  subgraph soroban [Soroban Env]
    SoroPool[Soroswap pool]
    PhoenixPool[Phoenix pool]
    AquaPool[Aquarius pool]
  end
  XLM --- SDEX_XLM_USDC
  USDC --- SDEX_XLM_USDC
  XLM --- SoroPool
  USDC --- SoroPool
  XLM --- PhoenixPool
  EURC --- AquaPool
```

## Edge types

| Type | `execution_env` | Source | Price function |
|------|-----------------|--------|----------------|
| `sdex_offer` | `classic` | Horizon order book | Walk the book |
| `sdex_path` | `classic` | Horizon strict paths | Protocol path find |
| `soroban_pool` | `soroban` | Soroban simulate / indexer | Constant product xy=k |
| `soroswap_api` | `soroban` | Soroswap quote API | Aggregated Soroban |
| `hybrid_bridge` | `hybrid` | Solver inventory | Fixed spread over best single-venue |

## Path search

1. Build graph from indexer snapshot
2. Run best-first search (Dijkstra on negative log price) for single-hop and multi-hop
3. Evaluate split routes (e.g. 80% Soroban / 20% SDEX) for large trades
4. Tag each route plan with `execution_env`
5. Reject hybrid routes for self-execution; flag for solver inventory

## Route plan

```typescript
interface RoutePlan {
  execution_env: "classic" | "soroban" | "hybrid";
  hops: RouteHop[];
  estimated_amount_out: string;
  price_impact_bps: number;
  inventory_required: boolean;
}

interface RouteHop {
  venue: string;
  pool_or_path: string;
  token_in: string;
  token_out: string;
  amount_in: string;
  amount_out: string;
}
```

## Execution paths

### Classic (SDEX)

```
User/Solver → path_payment_strict_receive → Horizon submit
```

Atomic in one classic transaction (up to 100 ops, typically 1 path payment).

### Soroban

```
User auth + Solver → Reactor.fill() → Router.swap(plan)
```

Atomic in one Soroban transaction via router contract.

### Hybrid

```
Solver: inventory pre-positioned on both venues
1. User receives output from solver (Soroban or classic leg)
2. Solver hedges on other venue (may be separate tx)
```

Not atomic for the user unless solver guarantees fill (OFA bid is binding).

## Quote comparison modes

The API returns three quote classes for transparency:

1. **sdex_only** — Horizon path payment simulation
2. **soroban_only** — Best Soroban AMM path (local graph or Soroswap API)
3. **best_combined** — Winner across all single-env routes; hybrid if solver available
