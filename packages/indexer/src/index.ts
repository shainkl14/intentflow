import { Horizon } from "@stellar/stellar-sdk";
import {
  assetToStellarSdk,
  getCorridorAssets,
  getDefaultAssets,
  getNetworkConfig,
  type AssetRef,
  type LiquidityEdge,
  type LiquidityGraph,
  type StellarNetwork,
} from "@stellar-intent/shared";

export interface IndexerOptions {
  network?: StellarNetwork;
  pollMs?: number;
  /** When true (default), include synthetic Soroban pool edges for demos. */
  allowSynthetic?: boolean;
}

function allowSyntheticLiquidity(explicit?: boolean): boolean {
  if (explicit !== undefined) return explicit;
  return process.env.ALLOW_SYNTHETIC_LIQUIDITY !== "false";
}

export class LiquidityIndexer {
  private horizon: Horizon.Server;
  private network: StellarNetwork;
  private allowSynthetic: boolean;
  private graph: LiquidityGraph = {
    assets: new Set(),
    edges: [],
    updated_at: 0,
  };
  private pollTimer: ReturnType<typeof setInterval> | null = null;

  constructor(opts: IndexerOptions = {}) {
    this.network = opts.network ?? getNetworkConfig().network;
    this.allowSynthetic = allowSyntheticLiquidity(opts.allowSynthetic);
    const cfg = getNetworkConfig(this.network);
    this.horizon = new Horizon.Server(cfg.horizonUrl);
    if (opts.pollMs) {
      this.startPolling(opts.pollMs);
    }
  }

  getGraph(): LiquidityGraph {
    return this.graph;
  }

  startPolling(ms: number): void {
    void this.sync();
    this.pollTimer = setInterval(() => void this.sync(), ms);
  }

  stopPolling(): void {
    if (this.pollTimer) clearInterval(this.pollTimer);
  }

  async sync(): Promise<LiquidityGraph> {
    const edges: LiquidityEdge[] = [];
    const assets = new Set<string>();
    const corridor = getCorridorAssets(this.network);
    const { xlm, usdc } = getDefaultAssets(this.network);

    assets.add(xlm.id);
    assets.add(usdc.id);
    assets.add(corridor.xlm.classic.id);
    assets.add(corridor.usdc.classic.id);

    // SDEX uses classic twins so Horizon order books work for the corridor.
    const sdexEdges = await this.fetchSdexEdges(
      corridor.xlm.classic,
      corridor.usdc.classic,
    );
    edges.push(...sdexEdges);

    const poolEdges = await this.fetchProtocolPoolEdges();
    edges.push(...poolEdges);

    if (this.allowSynthetic) {
      edges.push(...this.getSorobanPoolEdges());
    }

    for (const e of edges) {
      assets.add(e.token_a);
      assets.add(e.token_b);
    }

    this.graph = {
      assets,
      edges,
      updated_at: Date.now(),
    };
    return this.graph;
  }

  private async fetchSdexEdges(
    base: AssetRef,
    quote: AssetRef,
  ): Promise<LiquidityEdge[]> {
    if (base.type === "contract" || quote.type === "contract") {
      return [];
    }
    try {
      const selling = assetToStellarSdk(base);
      const buying = assetToStellarSdk(quote);
      const book = await this.horizon.orderbook(selling, buying).call();

      let bidReserve = 0n;
      let askReserve = 0n;
      for (const b of book.bids ?? []) {
        bidReserve += BigInt(Math.floor(parseFloat(b.amount) * 1e7));
      }
      for (const a of book.asks ?? []) {
        askReserve += BigInt(Math.floor(parseFloat(a.amount) * 1e7));
      }

      if (bidReserve === 0n && askReserve === 0n) return [];

      return [
        {
          id: `sdex:${base.id}:${quote.id}`,
          venue: "sdex",
          execution_env: "classic",
          token_a: base.id,
          token_b: quote.id,
          reserve_a: askReserve || 1_000_000_000n,
          reserve_b: bidReserve || 1_000_000_000n,
          fee_bps: 0,
        },
      ];
    } catch {
      return [];
    }
  }

  private async fetchProtocolPoolEdges(): Promise<LiquidityEdge[]> {
    try {
      const pools = await this.horizon.liquidityPools().limit(20).call();
      const edges: LiquidityEdge[] = [];
      for (const pool of pools.records ?? []) {
        const reserves = pool.reserves ?? [];
        if (reserves.length < 2) continue;
        const a = reserves[0];
        const b = reserves[1];
        const tokenA = this.horizonAssetToId(a.asset);
        const tokenB = this.horizonAssetToId(b.asset);
        edges.push({
          id: `pool:${pool.id}`,
          venue: "protocol_amm",
          execution_env: "classic",
          token_a: tokenA,
          token_b: tokenB,
          reserve_a: BigInt(Math.floor(parseFloat(a.amount) * 1e7)),
          reserve_b: BigInt(Math.floor(parseFloat(b.amount) * 1e7)),
          fee_bps: Math.round(Number(pool.fee_bp ?? 30)),
        });
      }
      return edges;
    } catch {
      return [];
    }
  }

  private horizonAssetToId(asset: string): string {
    if (asset === "native") return "native:XLM";
    const parts = asset.split(":");
    if (parts.length === 2) return `classic:${parts[0]}:${parts[1]}`;
    return asset;
  }

  /** Synthetic Soroban pool edges — disabled when ALLOW_SYNTHETIC_LIQUIDITY=false */
  private getSorobanPoolEdges(): LiquidityEdge[] {
    const { xlm, usdc } = getDefaultAssets(this.network);
    return [
      {
        id: "soroswap:xlm-usdc",
        venue: "soroswap",
        execution_env: "soroban",
        token_a: xlm.id,
        token_b: usdc.id,
        reserve_a: 50_000_000_000_000n,
        reserve_b: 10_000_000_000_000n,
        fee_bps: 30,
      },
      {
        id: "phoenix:xlm-usdc",
        venue: "phoenix",
        execution_env: "soroban",
        token_a: xlm.id,
        token_b: usdc.id,
        reserve_a: 20_000_000_000_000n,
        reserve_b: 4_000_000_000_000n,
        fee_bps: 30,
      },
      {
        id: "aqua:xlm-usdc",
        venue: "aquarius",
        execution_env: "soroban",
        token_a: xlm.id,
        token_b: usdc.id,
        reserve_a: 30_000_000_000_000n,
        reserve_b: 6_000_000_000_000n,
        fee_bps: 10,
      },
    ];
  }

  async simulatePathPayment(
    sourceAsset: AssetRef,
    destAsset: AssetRef,
    destAmount: string,
    sourceAccount: string,
  ): Promise<{ source_amount: string; path: string[] } | null> {
    try {
      const dest = assetToStellarSdk(destAsset);
      const result = await this.horizon
        .strictReceivePaths(sourceAccount, dest, destAmount)
        .call();
      const best = result.records?.[0];
      if (!best) return null;
      return {
        source_amount: best.source_amount,
        path: (best.path ?? []).map((p) =>
          p.asset_type === "native"
            ? "native"
            : `${p.asset_code}:${p.asset_issuer}`,
        ),
      };
    } catch {
      return null;
    }
  }
}

export { LiquidityIndexer as Indexer };
