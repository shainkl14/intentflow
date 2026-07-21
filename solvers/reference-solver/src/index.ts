import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";

dotenv.config({
  path: path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../.env"),
});
dotenv.config();

import { createServer } from "node:http";
import { Keypair } from "@stellar/stellar-sdk";
import { IntentClient } from "@stellar-intent/sdk";
import { settleIntentFill } from "@stellar-intent/settlement";
import {
  stroopsToDecimal,
  type AuctionState,
  type SolverBid,
} from "@stellar-intent/shared";
import { createHash } from "node:crypto";

const API_URL = process.env.INTENT_API_URL ?? "http://localhost:8787";
const HEALTH_PORT = Number(process.env.PORT ?? 0);
const POLL_MS = Number(process.env.SOLVER_POLL_MS ?? 1500);
const SOLVER_ID = process.env.SOLVER_ID ?? "reference-solver-1";
const IMPROVE_BPS = Number(process.env.SOLVER_IMPROVE_BPS ?? 50);
const SETTLE_ENABLED = process.env.SOLVER_SETTLE !== "false";
const E2E_MODE = process.env.E2E_MODE === "true";
const REACTOR_ID = process.env.REACTOR_ID ?? "";

const client = new IntentClient({ baseUrl: API_URL });

function resolveSolverSecret(): string {
  if (process.env.SOLVER_SECRET_KEY) return process.env.SOLVER_SECRET_KEY;
  if (E2E_MODE) {
    throw new Error("E2E_MODE requires SOLVER_SECRET_KEY");
  }
  const seed = createHash("sha256")
    .update(`stellar-intent-demo-solver:${SOLVER_ID}`)
    .digest();
  const kp = Keypair.fromRawEd25519Seed(seed);
  console.log(
    JSON.stringify({
      ts: new Date().toISOString(),
      scope: "solver",
      message: "using_ephemeral_demo_key",
      public_key: kp.publicKey(),
      hint: "Set SOLVER_SECRET_KEY to override",
    }),
  );
  return kp.secret();
}

const SOLVER_SECRET = resolveSolverSecret();
const settled = new Set<string>();

function signBid(bid: Omit<SolverBid, "signature">, secret: string): SolverBid {
  const kp = Keypair.fromSecret(secret);
  const payload = JSON.stringify({
    solver_id: bid.solver_id,
    intent_hash: bid.intent_hash,
    amount_out: bid.amount_out,
    route: bid.route,
  });
  const hash = createHash("sha256").update(payload).digest();
  return { ...bid, signature: kp.sign(hash).toString("hex") };
}

function alreadyBid(auction: AuctionState): boolean {
  return auction.bids.some((b) => b.solver_id === SOLVER_ID);
}

async function bidOnAuction(auction: AuctionState): Promise<void> {
  if (auction.status !== "open" || alreadyBid(auction)) return;

  const intent = auction.signed_intent.intent;
  const amountIn = intent.amount_in ?? "0";
  const tokenIn = intent.token_in.code ?? intent.token_in.id;
  const tokenOut = intent.token_out.code ?? intent.token_out.id;

  const quote = await client.quote({
    token_in: tokenIn.includes("USDC") || tokenIn === "USDC" ? "USDC" : "XLM",
    token_out: tokenOut.includes("XLM") || tokenOut === "XLM" ? "XLM" : "USDC",
    amount: amountIn,
  });

  const best = quote.best ?? quote.quotes[0];
  if (!best) {
    console.log(
      JSON.stringify({
        scope: "solver",
        message: "no_quote_for_auction",
        intent_hash: auction.intent_hash,
      }),
    );
    return;
  }

  const improvedOut =
    (BigInt(best.amount_out) * BigInt(10000 + IMPROVE_BPS)) / 10000n;
  const minOut = BigInt(intent.min_amount_out ?? "0");
  const amountOut = improvedOut > minOut ? improvedOut : minOut + 1n;

  const bid = signBid(
    {
      solver_id: SOLVER_ID,
      intent_hash: auction.intent_hash,
      amount_out: amountOut.toString(),
      route: best.route,
      execution_env: best.route.execution_env,
      inventory_required: best.route.inventory_required,
      valid_until: Math.floor(Date.now() / 1000) + 120,
    },
    SOLVER_SECRET,
  );

  await client.submitBid(auction.intent_hash, bid);
  console.log(
    JSON.stringify({
      ts: new Date().toISOString(),
      scope: "solver",
      stage: "bid",
      message: "bid_submitted",
      intent_hash: auction.intent_hash,
      amount_out: amountOut.toString(),
      amount_out_human: stroopsToDecimal(amountOut),
      execution_env: bid.execution_env,
    }),
  );
}

async function settleClosedAuction(auction: AuctionState): Promise<void> {
  if (!SETTLE_ENABLED) return;
  if (auction.status !== "closed") return;
  if (!auction.winner || auction.winner.solver_id !== SOLVER_ID) return;
  if (settled.has(auction.intent_hash)) return;

  const userSecret = process.env.USER_SECRET_KEY;
  if (!userSecret) {
    console.log(
      JSON.stringify({
        scope: "solver",
        stage: "settle_skip",
        intent_hash: auction.intent_hash,
        reason: "USER_SECRET_KEY not set (required for automated settle)",
      }),
    );
    return;
  }

  settled.add(auction.intent_hash);
  console.log(
    JSON.stringify({
      scope: "solver",
      stage: "settle_start",
      intent_hash: auction.intent_hash,
      reactor_id: REACTOR_ID || null,
    }),
  );

  const result = await settleIntentFill({
    signedIntent: auction.signed_intent,
    amountOut: auction.winner.amount_out,
    intentHashHex: auction.intent_hash,
    userSecret,
    solverSecret: SOLVER_SECRET,
    reactorId: REACTOR_ID,
  });

  if (!result.ok || !result.tx_hash) {
    console.error(
      JSON.stringify({
        scope: "solver",
        stage: "settle_failed",
        intent_hash: auction.intent_hash,
        error: result.error,
      }),
    );
    await client.reportFail(auction.intent_hash, result.error ?? "settle_failed");
    return;
  }

  await client.reportFill(auction.intent_hash, {
    tx_hash: result.tx_hash,
    amount_out: result.amount_out ?? auction.winner.amount_out,
  });

  console.log(
    JSON.stringify({
      scope: "solver",
      stage: "filled",
      intent_hash: auction.intent_hash,
      tx_hash: result.tx_hash,
      dry_run: result.dry_run ?? false,
    }),
  );
}

async function poll(): Promise<void> {
  const { auctions: open } = await client.listAuctions("open");
  for (const auction of open) {
    try {
      await bidOnAuction(auction);
    } catch (e) {
      console.error(
        JSON.stringify({
          scope: "solver",
          message: "bid_failed",
          intent_hash: auction.intent_hash,
          error: String(e),
        }),
      );
    }
  }

  const { auctions: closed } = await client.listAuctions("closed");
  for (const auction of closed) {
    try {
      await settleClosedAuction(auction);
    } catch (e) {
      console.error(
        JSON.stringify({
          scope: "solver",
          message: "settle_failed",
          intent_hash: auction.intent_hash,
          error: String(e),
        }),
      );
    }
  }
}

async function waitForApi(retries = 30, delayMs = 1000): Promise<void> {
  for (let i = 1; i <= retries; i++) {
    try {
      const health = await client.health();
      console.log(
        JSON.stringify({
          scope: "solver",
          message: "health",
          attempt: i,
          ...health,
        }),
      );
      return;
    } catch (e) {
      console.log(
        JSON.stringify({
          scope: "solver",
          message: "api_unavailable",
          attempt: i,
          error: String(e),
        }),
      );
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }
  throw new Error(`Intent API unreachable at ${API_URL}`);
}

async function main() {
  console.log(
    JSON.stringify({
      ts: new Date().toISOString(),
      scope: "solver",
      message: "started",
      api: API_URL,
      solver_id: SOLVER_ID,
      poll_ms: POLL_MS,
      settle_enabled: SETTLE_ENABLED,
      e2e_mode: E2E_MODE,
    }),
  );

  await waitForApi();

  if (HEALTH_PORT > 0) {
    createServer((_req, res) => {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(
        JSON.stringify({
          ok: true,
          service: "reference-solver",
          solver_id: SOLVER_ID,
        }),
      );
    }).listen(HEALTH_PORT, () => {
      console.log(
        JSON.stringify({
          scope: "solver",
          message: "health_server",
          port: HEALTH_PORT,
        }),
      );
    });
  }

  const tick = () =>
    poll().catch((e) =>
      console.error(JSON.stringify({ scope: "solver", error: String(e) })),
    );
  await tick();
  setInterval(tick, POLL_MS);
}

main().catch((e) => {
  console.error(JSON.stringify({ scope: "solver", fatal: String(e) }));
  process.exit(1);
});
