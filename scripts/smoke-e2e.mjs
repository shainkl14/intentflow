/**
 * End-to-end smoke: quote → open OFA → solver bid → close → print shapes.
 * Requires Intent API on :8787 and (preferably) reference-solver running.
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

function log(label, data) {
  console.log(`\n=== ${label} ===`);
  console.log(JSON.stringify(data, null, 2));
}

async function wait(ms) {
  await new Promise((r) => setTimeout(r, ms));
}

async function main() {
  const health = await fetch(`${BASE}/health`).then((r) => r.json());
  log("GET /health", health);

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
  log("POST /api/v1/quote (frontend model)", {
    latency_ms: quote.latency_ms,
    amount_in: quote.amount_in,
    amount_in_human: quote.amount_in_human,
    token_in: quote.token_in,
    token_out: quote.token_out,
    best_mode: quote.best?.mode,
    best_amount_out: quote.best?.amount_out,
    best_amount_out_human: quote.best
      ? stroopsToDecimal(BigInt(quote.best.amount_out))
      : null,
    quote_modes: (quote.quotes ?? []).map((q) => ({
      mode: q.mode,
      amount_out: q.amount_out,
      env: q.route?.execution_env,
      hops: q.route?.hops?.length,
    })),
  });

  if (!quote.best && !(quote.quotes?.length > 0)) {
    throw new Error("No quotes returned — cannot open auction");
  }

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
  log("POST /api/v1/intents → auction opened", {
    intent_hash: opened.auction.intent_hash,
    status: opened.auction.status,
    opens: opened.auction.opened_at,
    closes: opened.auction.closes_at,
    duration_sec: opened.auction.closes_at - opened.auction.opened_at,
    bids: opened.auction.bids.length,
  });

  // Wait for reference solver to bid.
  const waitMs = (AUCTION_SEC + 1) * 1000;
  console.log(`\nWaiting ${waitMs}ms for solver bids…`);
  let ticks = 0;
  const end = Date.now() + waitMs;
  while (Date.now() < end) {
    await wait(800);
    const { auctions } = await fetch(`${BASE}/api/v1/auctions?status=open`).then((r) =>
      r.json(),
    );
    const a = auctions.find((x) => x.intent_hash === intent_hash);
    ticks += 1;
    console.log(
      `  tick ${ticks}: bids=${a?.bids?.length ?? 0} status=${a?.status ?? "missing"}`,
    );
    if ((a?.bids?.length ?? 0) > 0) break;
  }

  const listed = await fetch(`${BASE}/api/v1/auctions`).then((r) => r.json());
  log("GET /api/v1/auctions", {
    count: listed.count,
    open: listed.auctions.filter((a) => a.status === "open").length,
    sample: listed.auctions[0]
      ? {
          intent_hash: listed.auctions[0].intent_hash,
          status: listed.auctions[0].status,
          bids: listed.auctions[0].bids.map((b) => ({
            solver_id: b.solver_id,
            amount_out: b.amount_out,
            amount_out_human: stroopsToDecimal(BigInt(b.amount_out)),
            execution_env: b.execution_env,
          })),
        }
      : null,
  });

  const closed = await fetch(`${BASE}/api/v1/intents/${intent_hash}/close`, {
    method: "POST",
  }).then(async (r) => {
    const body = await r.json();
    if (!r.ok) throw new Error(JSON.stringify(body));
    return body;
  });
  log("POST /api/v1/intents/:hash/close (frontend model)", {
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

  const inventory = await fetch(`${BASE}/api/v1/inventory`).then((r) => r.json());
  log("GET /api/v1/inventory", inventory);

  if (!closed.auction.winner) {
    console.error(
      "\n⚠ No winner — start reference solver (`npm run dev:solver`) and re-run.",
    );
    process.exitCode = 2;
  } else {
    console.log("\n✓ Smoke OK — winner selected.");
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
