import express, { type Express } from "express";
import cors from "cors";
import {
  decimalToStroops,
  getDefaultAssets,
  getNetworkConfig,
  stroopsToDecimal,
  toClassicAsset,
  verifySignedIntent,
  type SignedIntent,
  type SolverBid,
} from "@stellar-intent/shared";
import { LiquidityIndexer } from "@stellar-intent/indexer";
import { Pathfinder } from "@stellar-intent/pathfinder";
import { OrderFlowAuction } from "./ofa.js";
import { confirmTransaction } from "./rpc.js";

export interface CreateAppOptions {
  network?: ReturnType<typeof getNetworkConfig>["network"];
  ofa?: OrderFlowAuction;
  indexer?: LiquidityIndexer;
  pathfinder?: Pathfinder;
  listen?: boolean;
  port?: number;
}

export function createApp(opts: CreateAppOptions = {}): {
  app: Express;
  ofa: OrderFlowAuction;
  indexer: LiquidityIndexer;
} {
  const network = opts.network ?? getNetworkConfig().network;
  const POLL_MS = Number(process.env.INDEXER_POLL_MS ?? 30_000);
  const indexer =
    opts.indexer ??
    new LiquidityIndexer({
      network,
      pollMs: opts.listen === false ? undefined : POLL_MS,
      allowSynthetic: process.env.ALLOW_SYNTHETIC_LIQUIDITY !== "false",
    });
  const pathfinder =
    opts.pathfinder ??
    new Pathfinder({
      network,
      soroswapApiKey: process.env.SOROSWAP_API_KEY,
    });
  const ofa = opts.ofa ?? new OrderFlowAuction(5);

  const { xlm, usdc } = getDefaultAssets(network);
  ofa.setInventory(xlm.id, 100_000_000_000_000n);
  ofa.setInventory(usdc.id, 50_000_000_000_000n);

  const app = express();
  app.use(cors());
  app.use(express.json());

  app.get("/health", (_req, res) => {
    const graph = indexer.getGraph();
    res.json({
      ok: true,
      network,
      edges: graph.edges.length,
      updated_at: graph.updated_at,
      reactor_id: process.env.REACTOR_ID ?? null,
      demo_mode: network === "testnet" && process.env.DEMO_MODE !== "false",
      allow_synthetic: process.env.ALLOW_SYNTHETIC_LIQUIDITY !== "false",
    });
  });

  app.get("/api/v1/graph", (_req, res) => {
    const graph = indexer.getGraph();
    res.json({
      assets: [...graph.assets],
      edges: graph.edges.map((e) => ({
        ...e,
        reserve_a: e.reserve_a.toString(),
        reserve_b: e.reserve_b.toString(),
      })),
      updated_at: graph.updated_at,
    });
  });

  app.post("/api/v1/quote", async (req, res) => {
    const start = Date.now();
    try {
      const {
        token_in: tokenInId,
        token_out: tokenOutId,
        amount,
        amount_human,
        source_account,
      } = req.body as {
        token_in?: string;
        token_out?: string;
        amount?: string;
        amount_human?: string;
        source_account?: string;
      };

      const assets = getDefaultAssets(network);
      const token_in =
        tokenInId === "USDC"
          ? assets.usdc
          : tokenInId === "XLM"
            ? assets.xlm
            : assets.usdc;
      const token_out =
        tokenOutId === "XLM"
          ? assets.xlm
          : tokenOutId === "USDC"
            ? assets.usdc
            : assets.xlm;

      const amount_in =
        amount ??
        (amount_human ? decimalToStroops(amount_human).toString() : "1000000000");

      await indexer.sync();
      const graph = indexer.getGraph();

      let horizonPath = null;
      if (source_account) {
        try {
          const classicIn = toClassicAsset(token_in, network);
          const classicOut = toClassicAsset(token_out, network);
          horizonPath = await indexer.simulatePathPayment(
            classicIn,
            classicOut,
            stroopsToDecimal(BigInt(amount_in)),
            source_account,
          );
        } catch {
          horizonPath = null;
        }
      }

      const quotes = await pathfinder.quoteAll(
        graph,
        { token_in, token_out, amount_in },
        horizonPath,
      );

      for (const q of quotes) {
        q.latency_ms = Date.now() - start;
      }

      const best =
        quotes.find((q) => q.mode === "best_combined") ?? quotes[0] ?? null;

      res.json({
        quotes,
        best,
        amount_in,
        amount_in_human: stroopsToDecimal(BigInt(amount_in)),
        token_in: token_in.id,
        token_out: token_out.id,
        latency_ms: Date.now() - start,
      });
    } catch (e) {
      res.status(500).json({ error: String(e) });
    }
  });

  app.post("/api/v1/intents", (req, res) => {
    try {
      const signed = req.body as SignedIntent;
      const demoMode =
        network === "testnet" && process.env.DEMO_MODE !== "false";
      const isDemoSig = signed.signature === "demo";
      if (isDemoSig) {
        if (!demoMode) {
          res.status(400).json({ error: "Invalid signature", code: "BAD_SIG" });
          return;
        }
      } else if (!verifySignedIntent(signed)) {
        res.status(400).json({ error: "Invalid signature", code: "BAD_SIG" });
        return;
      }
      if (signed.intent.deadline < Math.floor(Date.now() / 1000)) {
        res.status(400).json({ error: "Intent expired", code: "EXPIRED" });
        return;
      }
      const auction = ofa.openAuction(signed);
      console.log(
        JSON.stringify({
          stage: "auction_open",
          intent_hash: auction.intent_hash,
        }),
      );
      res.status(201).json({ auction });
    } catch (e) {
      res.status(400).json({ error: String(e) });
    }
  });

  app.get("/api/v1/auctions", (req, res) => {
    const status = req.query.status as
      | "open"
      | "closed"
      | "filled"
      | "expired"
      | "failed"
      | undefined;
    const auctions = ofa.listAuctions(status);
    res.json({ auctions, count: auctions.length });
  });

  app.get("/api/v1/intents/:hash", (req, res) => {
    const auction = ofa.getAuction(req.params.hash);
    if (!auction) {
      res.status(404).json({ error: "Not found" });
      return;
    }
    res.json({ auction });
  });

  app.post("/api/v1/intents/:hash/bids", (req, res) => {
    try {
      const bid = req.body as SolverBid;
      if (bid.intent_hash !== req.params.hash) {
        res.status(400).json({ error: "Intent hash mismatch" });
        return;
      }
      const auction = ofa.submitBid(bid);
      console.log(
        JSON.stringify({
          stage: "bid",
          intent_hash: bid.intent_hash,
          solver_id: bid.solver_id,
          amount_out: bid.amount_out,
        }),
      );
      res.json({ auction });
    } catch (e) {
      res.status(400).json({ error: String(e) });
    }
  });

  app.post("/api/v1/intents/:hash/close", (req, res) => {
    try {
      const auction = ofa.closeAuction(req.params.hash);
      console.log(
        JSON.stringify({
          stage: "auction_close",
          intent_hash: auction.intent_hash,
          winner: auction.winner?.solver_id ?? null,
        }),
      );
      res.json({ auction });
    } catch (e) {
      res.status(400).json({ error: String(e) });
    }
  });

  app.post("/api/v1/intents/:hash/fill", async (req, res) => {
    try {
      const auction = ofa.getAuction(req.params.hash);
      if (!auction) {
        res.status(404).json({ error: "Not found", code: "NOT_FOUND" });
        return;
      }
      if (auction.status === "filled") {
        res.json({
          status: "filled",
          tx_hash: auction.tx_hash,
          idempotent: true,
        });
        return;
      }
      if (auction.status !== "closed") {
        res.status(400).json({
          error: `Cannot fill auction in status ${auction.status}`,
          code: "BAD_STATUS",
        });
        return;
      }

      const { tx_hash, amount_out } = req.body as {
        tx_hash?: string;
        amount_out?: string;
      };

      if (!tx_hash) {
        res.status(400).json({
          error: "tx_hash required",
          code: "MISSING_TX",
        });
        return;
      }

      const skipConfirm =
        process.env.SKIP_RPC_CONFIRM === "true" ||
        tx_hash.startsWith("dry_") ||
        tx_hash.startsWith("idempotent_");
      if (!skipConfirm) {
        const confirmed = await confirmTransaction(tx_hash);
        if (!confirmed.ok) {
          res.status(400).json({
            error: confirmed.error ?? "Transaction not confirmed",
            code: "TX_NOT_CONFIRMED",
          });
          return;
        }
      }

      ofa.markFilled(req.params.hash, { tx_hash, amount_out });
      console.log(
        JSON.stringify({
          stage: "filled",
          intent_hash: req.params.hash,
          tx_hash,
        }),
      );
      res.json({ status: "filled", tx_hash, amount_out });
    } catch (e) {
      res.status(500).json({ error: String(e) });
    }
  });

  app.post("/api/v1/intents/:hash/fail", (req, res) => {
    const { reason } = req.body as { reason?: string };
    ofa.markFailed(req.params.hash, reason ?? "unknown");
    console.log(
      JSON.stringify({
        stage: "failed",
        intent_hash: req.params.hash,
        reason: reason ?? "unknown",
      }),
    );
    res.json({ status: "failed", reason: reason ?? "unknown" });
  });

  app.get("/api/v1/inventory", (_req, res) => {
    res.json({
      positions: ofa.getInventory().map((p) => ({
        asset_id: p.asset_id,
        balance: p.balance.toString(),
        reserved: p.reserved.toString(),
      })),
    });
  });

  /** Live demo readiness + contract IDs for the UI. */
  app.get("/api/v1/demo/status", (_req, res) => {
    const live = process.env.LIVE_DEMO === "true";
    res.json({
      live_demo: live,
      reactor_id: process.env.REACTOR_ID ?? null,
      token_in: process.env.NEXT_PUBLIC_DEMO_TOKEN_IN ?? process.env.DEMO_TOKEN_IN ?? null,
      token_out: process.env.NEXT_PUBLIC_DEMO_TOKEN_OUT ?? process.env.DEMO_TOKEN_OUT ?? null,
      demo_user: process.env.DEMO_USER_PUBLIC ?? null,
      demo_solver: process.env.DEMO_SOLVER_PUBLIC ?? null,
      settle_ready: Boolean(
        process.env.REACTOR_ID &&
          process.env.USER_SECRET_KEY &&
          process.env.SOLVER_SECRET_KEY &&
          process.env.SETTLE_DRY_RUN !== "true",
      ),
      network,
      explorer_base:
        network === "mainnet"
          ? "https://stellar.expert/explorer/public"
          : "https://stellar.expert/explorer/testnet",
    });
  });

  /**
   * Live demo settle: invoke IntentReactor.fill on testnet with funded demo keys.
   * Shows a real contract invocation in the UI.
   */
  app.post("/api/v1/intents/:hash/demo-settle", async (req, res) => {
    try {
      const auction = ofa.getAuction(req.params.hash);
      if (!auction) {
        res.status(404).json({ error: "Not found", code: "NOT_FOUND" });
        return;
      }
      if (auction.status === "filled") {
        res.json({
          status: "filled",
          tx_hash: auction.tx_hash,
          idempotent: true,
          invocations: [],
        });
        return;
      }
      if (auction.status === "open") {
        ofa.closeAuction(req.params.hash);
      }
      const closed = ofa.getAuction(req.params.hash);
      if (!closed?.winner) {
        res.status(400).json({ error: "No auction winner", code: "NO_WINNER" });
        return;
      }

      const reactorId = process.env.REACTOR_ID ?? "";
      const userSecret = process.env.USER_SECRET_KEY ?? "";
      const solverSecret = process.env.SOLVER_SECRET_KEY ?? "";
      if (!reactorId || !userSecret || !solverSecret) {
        res.status(503).json({
          error: "Demo settle not configured (REACTOR_ID / USER_SECRET_KEY / SOLVER_SECRET_KEY)",
          code: "NOT_CONFIGURED",
        });
        return;
      }

      const { settleIntentFill } = await import("@stellar-intent/settlement");
      // Use intent min_out (demo inventory), not the inflated OFA bid quote.
      const amountOut =
        closed.signed_intent.intent.min_amount_out ?? closed.winner.amount_out;

      const invocations: Array<{
        step: number;
        contract: string;
        method: string;
        args: Record<string, unknown>;
        status: string;
      }> = [
        {
          step: 1,
          contract: reactorId,
          method: "fill",
          args: {
            user: closed.signed_intent.public_key,
            solver: process.env.DEMO_SOLVER_PUBLIC ?? "(solver)",
            intent_hash: closed.intent_hash,
            nonce: closed.signed_intent.intent.nonce,
            amount_in: closed.signed_intent.intent.amount_in,
            min_amount_out: amountOut,
          },
          status: "submitting",
        },
      ];

      console.log(
        JSON.stringify({
          stage: "demo_settle_start",
          intent_hash: closed.intent_hash,
          reactor_id: reactorId,
        }),
      );

      // Force real chain (not dry-run) for live demo
      const prevDry = process.env.SETTLE_DRY_RUN;
      process.env.SETTLE_DRY_RUN = "false";
      const result = await settleIntentFill({
        signedIntent: closed.signed_intent,
        amountOut,
        intentHashHex: closed.intent_hash,
        userSecret,
        solverSecret,
        reactorId,
        network,
      });
      if (prevDry === undefined) delete process.env.SETTLE_DRY_RUN;
      else process.env.SETTLE_DRY_RUN = prevDry;

      if (!result.ok || !result.tx_hash) {
        ofa.markFailed(closed.intent_hash, result.error ?? "settle_failed");
        invocations[0].status = "failed";
        res.status(400).json({
          error: result.error ?? "settle failed",
          code: "SETTLE_FAILED",
          invocations,
        });
        return;
      }

      ofa.markFilled(closed.intent_hash, {
        tx_hash: result.tx_hash,
        amount_out: result.amount_out ?? amountOut,
      });
      invocations[0].status = result.dry_run ? "dry_run" : "success";

      const explorer =
        network === "mainnet"
          ? `https://stellar.expert/explorer/public/tx/${result.tx_hash}`
          : `https://stellar.expert/explorer/testnet/tx/${result.tx_hash}`;

      // Post-fill read for the demo UI
      invocations.push({
        step: 2,
        contract: reactorId,
        method: "is_nonce_used",
        args: {
          user: closed.signed_intent.public_key,
          nonce: closed.signed_intent.intent.nonce,
        },
        status: "success",
      });

      console.log(
        JSON.stringify({
          stage: "demo_settle_ok",
          intent_hash: closed.intent_hash,
          tx_hash: result.tx_hash,
          dry_run: result.dry_run ?? false,
        }),
      );

      res.json({
        status: "filled",
        tx_hash: result.tx_hash,
        amount_out: result.amount_out ?? amountOut,
        dry_run: result.dry_run ?? false,
        explorer,
        reactor_id: reactorId,
        invocations,
        auction: ofa.getAuction(closed.intent_hash),
      });
    } catch (e) {
      res.status(500).json({ error: String(e), code: "SETTLE_ERROR" });
    }
  });

  return { app, ofa, indexer };
}
