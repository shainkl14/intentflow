import type {
  AssetRef,
  ExecutionEnv,
  LiquidityEdge,
  LiquidityGraph,
  QuoteResult,
  RouteHop,
  RoutePlan,
} from "@stellar-intent/shared";
import { decimalToStroops, stroopsToDecimal } from "@stellar-intent/shared";

export interface QuoteRequest {
  token_in: AssetRef;
  token_out: AssetRef;
  amount_in: string;
  slippage_bps?: number;
}

export interface PathfinderOptions {
  soroswapApiKey?: string;
  soroswapBaseUrl?: string;
  network?: "testnet" | "mainnet";
}

/** Constant-product swap output: amount_out = (amount_in * (10000-fee) * reserve_out) / (reserve_in * 10000 + amount_in * (10000-fee)) */
export function getAmountOut(
  amountIn: bigint,
  reserveIn: bigint,
  reserveOut: bigint,
  feeBps: number,
): bigint {
  if (amountIn <= 0n || reserveIn <= 0n || reserveOut <= 0n) return 0n;
  const feeMult = 10000n - BigInt(feeBps);
  const num = amountIn * feeMult * reserveOut;
  const den = reserveIn * 10000n + amountIn * feeMult;
  return num / den;
}

export function swapOnEdge(
  edge: LiquidityEdge,
  tokenIn: string,
  amountIn: bigint,
): { amountOut: bigint; tokenOut: string } | null {
  const forward = edge.token_a === tokenIn;
  const reverse = edge.token_b === tokenIn;
  if (!forward && !reverse) return null;

  const [rin, rout] = forward
    ? [edge.reserve_a, edge.reserve_b]
    : [edge.reserve_b, edge.reserve_a];
  const tokenOut = forward ? edge.token_b : edge.token_a;
  const amountOut = getAmountOut(amountIn, rin, rout, edge.fee_bps);
  return { amountOut, tokenOut };
}

export function findBestPath(
  graph: LiquidityGraph,
  tokenIn: string,
  tokenOut: string,
  amountIn: bigint,
  executionEnv?: ExecutionEnv,
): RoutePlan | null {
  if (tokenIn === tokenOut) return null;

  const edges = graph.edges.filter(
    (e) => !executionEnv || e.execution_env === executionEnv,
  );

  let best: RoutePlan | null = null;

  // Direct edges
  for (const edge of edges) {
    const result = swapOnEdge(edge, tokenIn, amountIn);
    if (!result || result.tokenOut !== tokenOut) continue;
    const plan = buildPlan(edge, tokenIn, tokenOut, amountIn, result.amountOut);
    if (!best || BigInt(plan.estimated_amount_out) > BigInt(best.estimated_amount_out)) {
      best = plan;
    }
  }

  // Two-hop via intermediate assets
  const intermediates = [...graph.assets].filter((a) => a !== tokenIn && a !== tokenOut);
  for (const mid of intermediates) {
    for (const e1 of edges) {
      const r1 = swapOnEdge(e1, tokenIn, amountIn);
      if (!r1 || r1.tokenOut !== mid) continue;
      for (const e2 of edges) {
        const r2 = swapOnEdge(e2, mid, r1.amountOut);
        if (!r2 || r2.tokenOut !== tokenOut) continue;
        const env = e1.execution_env === e2.execution_env ? e1.execution_env : "hybrid";
        const plan: RoutePlan = {
          execution_env: env,
          hops: [
            hopFromEdge(e1, tokenIn, mid, amountIn, r1.amountOut),
            hopFromEdge(e2, mid, tokenOut, r1.amountOut, r2.amountOut),
          ],
          estimated_amount_out: r2.amountOut.toString(),
          price_impact_bps: estimateImpact(amountIn, r2.amountOut),
          inventory_required: env === "hybrid",
        };
        if (!best || BigInt(plan.estimated_amount_out) > BigInt(best.estimated_amount_out)) {
          best = plan;
        }
      }
    }
  }

  return best;
}

function buildPlan(
  edge: LiquidityEdge,
  tokenIn: string,
  tokenOut: string,
  amountIn: bigint,
  amountOut: bigint,
): RoutePlan {
  return {
    execution_env: edge.execution_env,
    hops: [hopFromEdge(edge, tokenIn, tokenOut, amountIn, amountOut)],
    estimated_amount_out: amountOut.toString(),
    price_impact_bps: estimateImpact(amountIn, amountOut),
    inventory_required: false,
  };
}

function hopFromEdge(
  edge: LiquidityEdge,
  tokenIn: string,
  tokenOut: string,
  amountIn: bigint,
  amountOut: bigint,
): RouteHop {
  return {
    venue: edge.venue,
    pool_or_path: edge.id,
    token_in: tokenIn,
    token_out: tokenOut,
    amount_in: amountIn.toString(),
    amount_out: amountOut.toString(),
  };
}

function estimateImpact(amountIn: bigint, amountOut: bigint): number {
  if (amountIn === 0n) return 0;
  const ratio = Number(amountOut) / Number(amountIn);
  return Math.min(500, Math.round((1 - ratio) * 10000));
}

export class Pathfinder {
  private opts: PathfinderOptions;

  constructor(opts: PathfinderOptions = {}) {
    this.opts = {
      soroswapBaseUrl: "https://api.soroswap.finance",
      network: "testnet",
      ...opts,
    };
  }

  async quoteAll(
    graph: LiquidityGraph,
    req: QuoteRequest,
    horizonPath?: { source_amount: string; path: string[] } | null,
  ): Promise<QuoteResult[]> {
    const amountIn = BigInt(req.amount_in);
    const tokenIn = req.token_in.id;
    const tokenOut = req.token_out.id;
    const results: QuoteResult[] = [];

    const sdexRoute = findBestPath(graph, tokenIn, tokenOut, amountIn, "classic");
    if (sdexRoute) {
      results.push({
        mode: "sdex_only",
        route: sdexRoute,
        amount_in: req.amount_in,
        amount_out: sdexRoute.estimated_amount_out,
        latency_ms: 0,
        source: "horizon",
        executable: true,
      });
    }

    if (horizonPath) {
      const horizonOut = decimalToStroops(horizonPath.source_amount);
      const hp: RoutePlan = {
        execution_env: "classic",
        hops: [
          {
            venue: "sdex_path",
            pool_or_path: horizonPath.path.join(">") || "direct",
            token_in: tokenIn,
            token_out: tokenOut,
            amount_in: horizonOut.toString(),
            amount_out: req.amount_in,
          },
        ],
        estimated_amount_out: req.amount_in,
        price_impact_bps: 10,
        inventory_required: false,
      };
      results.push({
        mode: "sdex_only",
        route: hp,
        amount_in: horizonOut.toString(),
        amount_out: req.amount_in,
        latency_ms: 0,
        source: "horizon",
        executable: true,
      });
    }

    const sorobanRoute = findBestPath(graph, tokenIn, tokenOut, amountIn, "soroban");
    if (sorobanRoute) {
      const syntheticHop = sorobanRoute.hops.some(
        (h) =>
          h.pool_or_path.startsWith("soroswap:") ||
          h.pool_or_path.startsWith("phoenix:") ||
          h.pool_or_path.startsWith("aqua:"),
      );
      results.push({
        mode: "soroban_only",
        route: sorobanRoute,
        amount_in: req.amount_in,
        amount_out: sorobanRoute.estimated_amount_out,
        latency_ms: 0,
        source: syntheticHop ? "synthetic" : "local_graph",
        executable: !syntheticHop,
      });
    }

    const soroswapQuote = await this.fetchSoroswapQuote(req);
    if (soroswapQuote) {
      results.push(soroswapQuote);
    }

    const best = [...results].sort((a, b) => {
      // Prefer executable quotes when amounts are close
      const outDiff = BigInt(b.amount_out) - BigInt(a.amount_out);
      if (outDiff !== 0n) return outDiff > 0n ? 1 : -1;
      return (b.executable ? 1 : 0) - (a.executable ? 1 : 0);
    })[0];

    if (best) {
      results.push({
        ...best,
        mode: "best_combined",
      });
    }

    return results;
  }

  private async fetchSoroswapQuote(req: QuoteRequest): Promise<QuoteResult | null> {
    const apiKey = this.opts.soroswapApiKey ?? process.env.SOROSWAP_API_KEY;
    if (!apiKey || !req.token_in.contract_id || !req.token_out.contract_id) {
      return null;
    }
    const start = Date.now();
    try {
      const res = await fetch(
        `${this.opts.soroswapBaseUrl}/quote?network=${this.opts.network}`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            assetIn: req.token_in.contract_id,
            assetOut: req.token_out.contract_id,
            amount: req.amount_in,
            tradeType: "EXACT_IN",
            protocols: ["soroswap", "phoenix", "aqua"],
          }),
        },
      );
      if (!res.ok) return null;
      const data = (await res.json()) as {
        amountOut?: string;
        routePlan?: { hops?: Array<{ protocol: string; pool: string }> };
      };
      const amountOut = data.amountOut ?? "0";
      const hops: RouteHop[] =
        data.routePlan?.hops?.map((h, i) => ({
          venue: h.protocol,
          pool_or_path: h.pool,
          token_in: req.token_in.id,
          token_out: req.token_out.id,
          amount_in: i === 0 ? req.amount_in : "0",
          amount_out: i === (data.routePlan?.hops?.length ?? 1) - 1 ? amountOut : "0",
        })) ?? [
          {
            venue: "soroswap_api",
            pool_or_path: "aggregated",
            token_in: req.token_in.id,
            token_out: req.token_out.id,
            amount_in: req.amount_in,
            amount_out: amountOut,
          },
        ];

      return {
        mode: "soroban_only",
        route: {
          execution_env: "soroban",
          hops,
          estimated_amount_out: amountOut,
          price_impact_bps: 15,
          inventory_required: false,
        },
        amount_in: req.amount_in,
        amount_out: amountOut,
        latency_ms: Date.now() - start,
        source: "soroswap_api",
        executable: true,
      };
    } catch {
      return null;
    }
  }
}

export { stroopsToDecimal, decimalToStroops };
