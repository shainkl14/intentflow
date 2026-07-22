import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { Keypair } from "@stellar/stellar-sdk";
import {
  createSwapIntent,
  normalizeSignatureHex,
  sep53MessageHash,
  signIntent,
  verifySignedIntent,
} from "./intent.js";
import { getDefaultAssets } from "./assets.js";

describe("SEP-53 intent signatures", () => {
  it("matches SEP-53 test vector Hello, World!", () => {
    const seed = "SAKICEVQLYWGSOJS4WW7HZJWAHZVEEBS527LHK5V4MLJALYKICQCJXMW";
    const kp = Keypair.fromSecret(seed);
    const expected =
      "7cee5d6d885752104c85eea421dfdcb95abf01f1271d11c4bec3fcbd7874dccd6e2e98b97b8eb23b643cac4073bb77de5d07b0710139180ae9f3cbba78f2ba04";
    const sig = kp.sign(sep53MessageHash("Hello, World!"));
    assert.equal(sig.toString("hex"), expected);
  });

  it("signIntent / verifySignedIntent round-trip", () => {
    const kp = Keypair.random();
    const { xlm, usdc } = getDefaultAssets("testnet");
    const intent = createSwapIntent({
      signer: kp.publicKey(),
      token_in: usdc,
      token_out: xlm,
      amount_in: "1000000000",
      min_amount_out: "100000000",
      auction_duration_sec: 6,
      network: "testnet",
    });
    assert.equal(intent.auction_duration_sec, 6);
    assert.equal(intent.chain_id, "stellar:testnet");
    const signed = signIntent(intent, kp.secret());
    assert.equal(verifySignedIntent(signed), true);
  });

  it("rejects demo / short signatures without throwing", () => {
    const kp = Keypair.random();
    const { xlm, usdc } = getDefaultAssets("testnet");
    const intent = createSwapIntent({
      signer: kp.publicKey(),
      token_in: usdc,
      token_out: xlm,
      amount_in: "1",
      min_amount_out: "1",
    });
    const signed = signIntent(intent, kp.secret());
    assert.equal(verifySignedIntent({ ...signed, signature: "demo" }), false);
    assert.equal(verifySignedIntent({ ...signed, signature: "00" }), false);
  });

  it("normalizes base64 Freighter signatures to hex", () => {
    const hex =
      "7cee5d6d885752104c85eea421dfdcb95abf01f1271d11c4bec3fcbd7874dccd6e2e98b97b8eb23b643cac4073bb77de5d07b0710139180ae9f3cbba78f2ba04";
    const b64 = Buffer.from(hex, "hex").toString("base64");
    assert.equal(normalizeSignatureHex(b64), hex);
    assert.equal(normalizeSignatureHex(hex), hex);
  });
});
