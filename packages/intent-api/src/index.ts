import express from "express";
import cors from "cors";
import {
  decimalToStroops,
  getDefaultAssets,
  getNetworkConfig,
  stroopsToDecimal,
  verifySignedIntent,
  type SignedIntent,
  type SolverBid,
} from "@stellar-intent/shared";
import { LiquidityIndexer } from "@stellar-intent/indexer";
import { Pathfinder } from "@stellar-intent/pathfinder";
import { OrderFlowAuction } from "./ofa.js";

const PORT = Number(process.env.PORT ?? 8787);
const POLL_MS = Number(process.env.INDEXER_POLL_MS ?? 30_000);

const network = getNetworkConfig().network;
const indexer = new LiquidityIndexer({ network, pollMs: POLL_MS });
const pathfinder = new Pathfinder({
  network,
  soroswapApiKey: process.env.SOROSWAP_API_KEY,
});
const ofa = new OrderFlowAuction(5);

// Seed reference inventory for hybrid route demos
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
      tokenInId === "USDC" ? assets.usdc : tokenInId === "XLM" ? assets.xlm : assets.usdc;
    const token_out =
      tokenOutId === "XLM" ? assets.xlm : tokenOutId === "USDC" ? assets.usdc : assets.xlm;

    const amount_in = amount ?? (amount_human ? decimalToStroops(amount_human).toString() : "1000000000");

    await indexer.sync();
    const graph = indexer.getGraph();

    let horizonPath = null;
    if (source_account && token_out.type !== "contract") {
      horizonPath = await indexer.simulatePathPayment(
        token_in,
        token_out,
        stroopsToDecimal(BigInt(amount_in)),
        source_account,
      );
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
    // Testnet demo mode (default ON): allow signature "demo" for local UI.
    // Set DEMO_MODE=false to require SEP-53 wallet signatures.
    const demoMode =
      network === "testnet" && process.env.DEMO_MODE !== "false";
    const isDemoSig = signed.signature === "demo";
    if (isDemoSig) {
      if (!demoMode) {
        res.status(400).json({ error: "Invalid signature" });
        return;
      }
    } else if (!verifySignedIntent(signed)) {
      res.status(400).json({ error: "Invalid signature" });
      return;
    }
    const auction = ofa.openAuction(signed);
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
    res.json({ auction });
  } catch (e) {
    res.status(400).json({ error: String(e) });
  }
});

app.post("/api/v1/intents/:hash/close", (req, res) => {
  try {
    const auction = ofa.closeAuction(req.params.hash);
    res.json({ auction });
  } catch (e) {
    res.status(400).json({ error: String(e) });
  }
});

app.post("/api/v1/intents/:hash/fill", (req, res) => {
  ofa.markFilled(req.params.hash);
  res.json({ status: "filled" });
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

app.listen(PORT, () => {
  console.log(`Intent API listening on :${PORT} (${network})`);
});
