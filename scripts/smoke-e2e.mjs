/**
 * Off-chain smoke: quote → open OFA → solver bid → close.
 * Requires Intent API on :8787 and (preferably) reference-solver.
 *
 * SMOKE_REQUIRE_SOLVER=1 → exit 1 if no winner (CI fail-proof).
 * Default without winner → exit 2 (local soft fail).
 */
import { Keypair } from "@stellar/stellar-sdk";
import {
  createSwapIntent,
  hashIntent,
  getDefaultAssets,
  stroopsToDecimal,
} from "../packages/shared/dist/index.js";

const BASE = process.env.INTENT_API_URL ?? "http://127.0.0.1:8787";
const AUCTION_SEC = Number(process.env.SMOKE_AUCTION_SEC ?? 4);
const REQUIRE_SOLVER = process.env.SMOKE_REQUIRE_SOLVER === "1";
const REQUIRE_EXECUTABLE =
  process.env.SMOKE_REQUIRE_EXECUTABLE === "1" ||
  process.env.ALLOW_SYNTHETIC_LIQUIDITY === "false";

function log(label, data) {
  console.log(`\n=== ${label} ===`);
  console.log(JSON.stringify(data, null, 2));
}

async function wait(ms) {
  await new Promise((r) => setTimeout(r, ms));
}

function assert(condition, message) {
  if (!condition) throw new Error(`ASSERT: ${message}`);
}

async function assertHealth() {
  const health = await fetch(`${BASE}/health`).then(async (r) => {
    assert(r.ok, `health HTTP ${r.status}`);
    return r.json();
  });
  assert(health.ok === true, "health.ok !== true");
  log("assertHealth", health);
  return health;
}

async function assertQuote() {
  const quote = await fetch(`${BASE}/api/v1/quote`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      token_in: "XLM",
      token_out: "USDC",
      amount_human: "10",
    }),
  }).then(async (r) => {
    const body = await r.json();
    if (!r.ok) throw new Error(JSON.stringify(body));
    return body;
  });

  assert(
    quote.best || (quote.quotes?.length ?? 0) > 0,
    "No quotes returned — cannot open auction",
  );

  if (REQUIRE_EXECUTABLE) {
    const executable = (quote.quotes ?? []).filter(
      (q) => q.executable === true && q.source && q.source !== "synthetic",
    );
    assert(
      executable.length > 0 ||
        (quote.best?.executable === true && quote.best?.source !== "synthetic"),
      "No executable non-synthetic quotes (set SOROSWAP_API_KEY or live RPC)",
    );
  }

  log("assertQuote", {
    latency_ms: quote.latency_ms,
    amount_in: quote.amount_in,
    amount_in_human: quote.amount_in_human,
    best_mode: quote.best?.mode,
    best_amount_out: quote.best?.amount_out,
    best_source: quote.best?.source,
    best_executable: quote.best?.executable,
    quote_modes: (quote.quotes ?? []).map((q) => ({
      mode: q.mode,
      amount_out: q.amount_out,
      source: q.source,
      executable: q.executable,
      env: q.route?.execution_env,
    })),
  });
  return quote;
}

async function assertAuctionOpen(quote) {
  const best = quote.best ?? quote.quotes[0];
  const kp = Keypair.random();
  const { xlm, usdc } = getDefaultAssets("testnet");
  const minOut = (BigInt(best.amount_out) * 9950n) / 10000n;
  const intent = createSwapIntent({
    signer: kp.publicKey(),
    token_in: xlm,
    token_out: usdc,
    amount_in: quote.amount_in,
    min_amount_out: minOut.toString(),
    auction_duration_sec: AUCTION_SEC,
    network: "testnet",
  });
  const intent_hash = hashIntent(intent);
  const opened = await fetch(`${BASE}/api/v1/intents`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      intent,
      intent_hash,
      signature: "demo",
      public_key: kp.publicKey(),
    }),
  }).then(async (r) => {
    const body = await r.json();
    if (!r.ok) throw new Error(JSON.stringify(body));
    return body;
  });

  assert(opened.auction?.status === "open", "auction not open");
  assert(opened.auction.intent_hash === intent_hash, "intent_hash mismatch");
  log("assertAuctionOpen", {
    intent_hash: opened.auction.intent_hash,
    status: opened.auction.status,
    closes: opened.auction.closes_at,
  });
  return { intent_hash, kp, opened };
}

async function assertBid(intent_hash) {
  const waitMs = (AUCTION_SEC + 1) * 1000;
  console.log(`\nWaiting ${waitMs}ms for solver bids…`);
  let ticks = 0;
  let auction = null;
  const end = Date.now() + waitMs;
  while (Date.now() < end) {
    await wait(800);
    const { auctions } = await fetch(`${BASE}/api/v1/auctions?status=open`).then(
      (r) => r.json(),
    );
    auction = auctions.find((x) => x.intent_hash === intent_hash) ?? null;
    ticks += 1;
    console.log(
      `  tick ${ticks}: bids=${auction?.bids?.length ?? 0} status=${auction?.status ?? "missing"}`,
    );
    if ((auction?.bids?.length ?? 0) > 0) break;
  }
  return auction;
}

async function assertWinner(intent_hash) {
  const closed = await fetch(`${BASE}/api/v1/intents/${intent_hash}/close`, {
    method: "POST",
  }).then(async (r) => {
    const body = await r.json();
    if (!r.ok) throw new Error(JSON.stringify(body));
    return body;
  });

  log("assertWinner", {
    status: closed.auction.status,
    bids: closed.auction.bids.length,
    winner: closed.auction.winner
      ? {
          solver_id: closed.auction.winner.solver_id,
          amount_out: closed.auction.winner.amount_out,
          amount_out_human: stroopsToDecimal(
            BigInt(closed.auction.winner.amount_out),
          ),
          execution_env: closed.auction.winner.execution_env,
        }
      : null,
  });

  if (!closed.auction.winner) {
    const msg =
      "No winner — start reference solver (`npm run dev:solver`) and re-run.";
    if (REQUIRE_SOLVER) {
      throw new Error(msg);
    }
    console.error(`\n⚠ ${msg}`);
    process.exitCode = 2;
    return closed;
  }

  assert(
    closed.auction.status === "closed" || closed.auction.status === "filled",
    `unexpected status ${closed.auction.status}`,
  );
  console.log("\n✓ Smoke OK — winner selected.");
  return closed;
}

async function main() {
  await assertHealth();
  const quote = await assertQuote();
  const { intent_hash } = await assertAuctionOpen(quote);
  await assertBid(intent_hash);

  const listed = await fetch(`${BASE}/api/v1/auctions`).then((r) => r.json());
  log("GET /api/v1/auctions", {
    count: listed.count,
    open: listed.auctions.filter((a) => a.status === "open").length,
  });

  await assertWinner(intent_hash);

  const inventory = await fetch(`${BASE}/api/v1/inventory`).then((r) => r.json());
  log("GET /api/v1/inventory", inventory);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
