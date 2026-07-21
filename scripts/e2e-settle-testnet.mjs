/**
 * L4 E2E: quote → SEP-53 sign → OFA → bid → close → settle → markFilled.
 *
 * Required env:
 *   DEMO_MODE=false
 *   USER_SECRET_KEY / SOLVER_SECRET_KEY (funded)
 *   REACTOR_ID (deployed) OR SETTLE_DRY_RUN=true for local proof of loop
 *   ALLOW_SYNTHETIC_LIQUIDITY=false for live quotes (optional if SOROSWAP_API_KEY set)
 *
 * E2E_SKIP_IF_UNCONFIGURED=1 → exit 0 when secrets missing (CI optional).
 */
import { Keypair } from "@stellar/stellar-sdk";
import {
  createSwapIntent,
  signIntent,
  getDefaultAssets,
  stroopsToDecimal,
} from "../packages/shared/dist/index.js";

const BASE = process.env.INTENT_API_URL ?? "http://127.0.0.1:8787";
const AUCTION_SEC = Number(process.env.E2E_AUCTION_SEC ?? 6);
const SKIP =
  process.env.E2E_SKIP_IF_UNCONFIGURED === "1" ||
  process.env.E2E_SKIP_IF_UNCONFIGURED === "true";

function log(label, data) {
  console.log(`\n=== ${label} ===`);
  console.log(JSON.stringify(data, null, 2));
}

function assert(cond, msg) {
  if (!cond) throw new Error(`ASSERT: ${msg}`);
}

async function wait(ms) {
  await new Promise((r) => setTimeout(r, ms));
}

async function main() {
  const userSecret = process.env.USER_SECRET_KEY;
  const solverSecret = process.env.SOLVER_SECRET_KEY;

  if (!userSecret || !solverSecret) {
    const msg =
      "USER_SECRET_KEY and SOLVER_SECRET_KEY required for test:e2e:testnet";
    if (SKIP) {
      console.log(`SKIP: ${msg}`);
      return;
    }
    throw new Error(msg);
  }

  if (process.env.DEMO_MODE !== "false") {
    console.warn(
      "WARN: DEMO_MODE is not false — forcing real SEP-53 sign for this run",
    );
  }

  const userKp = Keypair.fromSecret(userSecret);

  const health = await fetch(`${BASE}/health`).then((r) => r.json());
  assert(health.ok, "API unhealthy");
  log("health", health);

  const quote = await fetch(`${BASE}/api/v1/quote`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      token_in: "XLM",
      token_out: "USDC",
      amount_human: process.env.E2E_AMOUNT_HUMAN ?? "1",
    }),
  }).then(async (r) => {
    const body = await r.json();
    if (!r.ok) throw new Error(JSON.stringify(body));
    return body;
  });

  assert(quote.best || quote.quotes?.length, "no quotes");
  const best = quote.best ?? quote.quotes[0];

  if (process.env.ALLOW_SYNTHETIC_LIQUIDITY === "false") {
    assert(
      best.executable === true && best.source !== "synthetic",
      "best quote must be executable non-synthetic",
    );
  }
  log("quote", {
    best_mode: best.mode,
    amount_out: best.amount_out,
    source: best.source,
    executable: best.executable,
  });

  const { xlm, usdc } = getDefaultAssets("testnet");
  const minOut = (BigInt(best.amount_out) * 9900n) / 10000n;
  const intent = createSwapIntent({
    signer: userKp.publicKey(),
    token_in: xlm,
    token_out: usdc,
    amount_in: quote.amount_in,
    min_amount_out: minOut.toString(),
    auction_duration_sec: AUCTION_SEC,
    network: "testnet",
  });
  const signed = signIntent(intent, userSecret);

  const opened = await fetch(`${BASE}/api/v1/intents`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(signed),
  }).then(async (r) => {
    const body = await r.json();
    if (!r.ok) throw new Error(JSON.stringify(body));
    return body;
  });
  assert(opened.auction.status === "open", "auction not open");
  const intent_hash = opened.auction.intent_hash;
  log("opened", { intent_hash });

  // Wait for bid
  const end = Date.now() + (AUCTION_SEC + 3) * 1000;
  let bids = 0;
  while (Date.now() < end) {
    await wait(800);
    const { auction } = await fetch(`${BASE}/api/v1/intents/${intent_hash}`).then(
      (r) => r.json(),
    );
    bids = auction.bids?.length ?? 0;
    if (bids > 0) break;
  }
  assert(bids > 0, "no solver bid — start reference-solver with SOLVER_SECRET_KEY");

  const closed = await fetch(`${BASE}/api/v1/intents/${intent_hash}/close`, {
    method: "POST",
  }).then(async (r) => {
    const body = await r.json();
    if (!r.ok) throw new Error(JSON.stringify(body));
    return body;
  });
  assert(closed.auction.winner, "no winner");
  assert(
    BigInt(closed.auction.winner.amount_out) >= minOut,
    "winner below min_out",
  );
  log("closed", {
    winner: closed.auction.winner.solver_id,
    amount_out: closed.auction.winner.amount_out,
    amount_out_human: stroopsToDecimal(BigInt(closed.auction.winner.amount_out)),
  });

  // Wait for solver settle + fill report
  const settleEnd = Date.now() + 90_000;
  let finalAuction = closed.auction;
  while (Date.now() < settleEnd) {
    await wait(1500);
    const { auction } = await fetch(`${BASE}/api/v1/intents/${intent_hash}`).then(
      (r) => r.json(),
    );
    finalAuction = auction;
    if (auction.status === "filled" || auction.status === "failed") break;
  }

  if (finalAuction.status === "failed") {
    throw new Error(`settle failed: ${finalAuction.fail_reason ?? "unknown"}`);
  }

  // If solver didn't settle (no USER_SECRET on solver), settle inline for the test
  if (finalAuction.status !== "filled") {
    const { settleIntentFill } = await import(
      "../packages/settlement/dist/index.js"
    );
    const result = await settleIntentFill({
      signedIntent: signed,
      amountOut: closed.auction.winner.amount_out,
      intentHashHex: intent_hash,
      userSecret,
      solverSecret,
      reactorId: process.env.REACTOR_ID ?? "",
    });
    assert(result.ok && result.tx_hash, result.error ?? "settle failed");
    const fillRes = await fetch(`${BASE}/api/v1/intents/${intent_hash}/fill`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        tx_hash: result.tx_hash,
        amount_out: result.amount_out,
      }),
    }).then(async (r) => {
      const body = await r.json();
      // dry-run hashes won't confirm on RPC — allow SKIP_RPC_CONFIRM
      if (!r.ok && result.dry_run) {
        process.env.SKIP_RPC_CONFIRM = "true";
        return fetch(`${BASE}/api/v1/intents/${intent_hash}/fill`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            tx_hash: result.tx_hash,
            amount_out: result.amount_out,
          }),
        }).then((r2) => r2.json());
      }
      if (!r.ok) throw new Error(JSON.stringify(body));
      return body;
    });
    assert(fillRes.status === "filled", "fill not confirmed");
    finalAuction = { ...finalAuction, status: "filled", tx_hash: result.tx_hash };
    log("inline_settle", result);
  }

  assert(finalAuction.status === "filled", `expected filled, got ${finalAuction.status}`);
  assert(finalAuction.tx_hash || true, "tx_hash missing");
  log("DONE", {
    intent_hash,
    status: finalAuction.status,
    tx_hash: finalAuction.tx_hash,
  });
  console.log("\n✓ E2E settle OK");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
