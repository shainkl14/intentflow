/**
 * Smoke the live demo settle path (IntentReactor.fill on testnet).
 * Requires API on :8787 with .env from bootstrap-demo.
 */
import { Keypair } from "@stellar/stellar-sdk";
import {
  createSwapIntent,
  signIntent,
  contractAsset,
  decimalToStroops,
} from "../packages/shared/dist/index.js";
import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const state = JSON.parse(readFileSync(resolve(ROOT, ".demo-state.json"), "utf8"));
const BASE = process.env.INTENT_API_URL ?? "http://127.0.0.1:8787";

async function main() {
  const health = await fetch(`${BASE}/health`).then((r) => r.json());
  console.log("health", health);
  const demo = await fetch(`${BASE}/api/v1/demo/status`).then((r) => r.json());
  console.log("demo", demo);
  if (!demo.settle_ready) throw new Error("settle not ready — check .env REACTOR_ID + keys");

  const user = Keypair.fromSecret(state.user_secret);
  const amount_in = decimalToStroops("1").toString();
  const min_out = ((BigInt(amount_in) * 90n) / 100n).toString();
  const intent = createSwapIntent({
    signer: user.publicKey(),
    token_in: contractAsset(state.token_in, "DEMOIN"),
    token_out: contractAsset(state.token_out, "DEMOOUT"),
    amount_in,
    min_amount_out: min_out,
    auction_duration_sec: 3,
    network: "testnet",
  });
  // Use demo signature path
  const signed = {
    intent,
    intent_hash: (await import("../packages/shared/dist/index.js")).hashIntent(intent),
    signature: "demo",
    public_key: user.publicKey(),
  };

  const opened = await fetch(`${BASE}/api/v1/intents`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(signed),
  }).then(async (r) => {
    const b = await r.json();
    if (!r.ok) throw new Error(JSON.stringify(b));
    return b;
  });
  console.log("opened", opened.auction.intent_hash);

  // Wait for solver bid
  for (let i = 0; i < 15; i++) {
    await new Promise((r) => setTimeout(r, 800));
    const { auction } = await fetch(
      `${BASE}/api/v1/intents/${opened.auction.intent_hash}`,
    ).then((r) => r.json());
    console.log(`  bids=${auction.bids.length}`);
    if (auction.bids.length > 0) break;
  }

  await fetch(`${BASE}/api/v1/intents/${opened.auction.intent_hash}/close`, {
    method: "POST",
  });

  console.log("demo-settle…");
  const settle = await fetch(
    `${BASE}/api/v1/intents/${opened.auction.intent_hash}/demo-settle`,
    { method: "POST", headers: { "content-type": "application/json" }, body: "{}" },
  ).then(async (r) => {
    const b = await r.json();
    console.log(JSON.stringify(b, null, 2));
    if (!r.ok) throw new Error(b.error ?? JSON.stringify(b));
    return b;
  });

  if (settle.status !== "filled") throw new Error("not filled");
  console.log("\n✓ Live demo settle OK", settle.tx_hash, settle.explorer);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
