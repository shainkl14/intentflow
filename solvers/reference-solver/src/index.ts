import "dotenv/config";
import { createServer } from "node:http";
import { Keypair } from "@stellar/stellar-sdk";
import { IntentClient } from "@stellar-intent/sdk";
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
/** Improve quoted out by 0.5% so this solver wins OFA demos. */
const IMPROVE_BPS = Number(process.env.SOLVER_IMPROVE_BPS ?? 50);

const client = new IntentClient({ baseUrl: API_URL });

/** Persist ephemeral demo key across restarts when SOLVER_SECRET_KEY is unset. */
function resolveSolverSecret(): string {
  if (process.env.SOLVER_SECRET_KEY) return process.env.SOLVER_SECRET_KEY;
  // Deterministic demo key so restarts keep the same solver identity.
  const seed = createHash("sha256")
    .update(`stellar-intent-demo-solver:${SOLVER_ID}`)
    .digest();
  // Ed25519 seed is 32 bytes → Keypair.fromRawEd25519Seed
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

  // Re-quote the same pair to build a competitive route.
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
      message: "bid_submitted",
      intent_hash: auction.intent_hash,
      amount_out: amountOut.toString(),
      amount_out_human: stroopsToDecimal(amountOut),
      execution_env: bid.execution_env,
      bids_total: (auction.bids.length ?? 0) + 1,
    }),
  );
}

async function pollOpenAuctions(): Promise<void> {
  const { auctions } = await client.listAuctions("open");
  if (auctions.length === 0) {
    console.log(
      JSON.stringify({
        ts: new Date().toISOString(),
        scope: "solver",
        message: "no_open_auctions",
      }),
    );
    return;
  }

  for (const auction of auctions) {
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
}

async function waitForApi(retries = 30, delayMs = 1000): Promise<void> {
  for (let i = 1; i <= retries; i++) {
    try {
      const health = await client.health();
      console.log(
        JSON.stringify({ scope: "solver", message: "health", attempt: i, ...health }),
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
    }),
  );

  await waitForApi();

  if (HEALTH_PORT > 0) {
    createServer((_req, res) => {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(
        JSON.stringify({ ok: true, service: "reference-solver", solver_id: SOLVER_ID }),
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

  // Immediate first poll, then interval (keep process alive).
  const tick = () =>
    pollOpenAuctions().catch((e) =>
      console.error(JSON.stringify({ scope: "solver", error: String(e) })),
    );
  await tick();
  setInterval(tick, POLL_MS);
}

main().catch((e) => {
  console.error(JSON.stringify({ scope: "solver", fatal: String(e) }));
  process.exit(1);
});
