import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { Keypair } from "@stellar/stellar-sdk";
import {
  createSwapIntent,
  signIntent,
  getDefaultAssets,
} from "@stellar-intent/shared";
import { settleIntentFill, parseBytes32Hex } from "./index.js";

describe("settlement", () => {
  it("parseBytes32Hex accepts 32-byte hex", () => {
    const buf = parseBytes32Hex("ab".repeat(32));
    assert.equal(buf.length, 32);
  });

  it("dry-run returns ok without reactor", async () => {
    process.env.SETTLE_DRY_RUN = "true";
    const kp = Keypair.random();
    const solver = Keypair.random();
    const { xlm, usdc } = getDefaultAssets("testnet");
    const intent = createSwapIntent({
      signer: kp.publicKey(),
      token_in: xlm,
      token_out: usdc,
      amount_in: "1000000000",
      min_amount_out: "1",
    });
    const signed = signIntent(intent, kp.secret());
    const result = await settleIntentFill({
      signedIntent: signed,
      amountOut: "100",
      intentHashHex: signed.intent_hash,
      userSecret: kp.secret(),
      solverSecret: solver.secret(),
      reactorId: "",
    });
    assert.equal(result.ok, true);
    assert.equal(result.dry_run, true);
    assert.ok(result.tx_hash?.startsWith("dry_"));
    delete process.env.SETTLE_DRY_RUN;
  });
});
