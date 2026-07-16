import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { OrderFlowAuction } from "./ofa.js";
import { createSwapIntent, signIntent } from "@stellar-intent/shared";
import { contractAsset, getDefaultAssets } from "@stellar-intent/shared";
import { Keypair } from "@stellar/stellar-sdk";

describe("OrderFlowAuction", () => {
  it("selects highest bid above min_out", () => {
    const ofa = new OrderFlowAuction(10);
    const kp = Keypair.random();
    const { xlm, usdc } = getDefaultAssets("testnet");
    const intent = createSwapIntent({
      signer: kp.publicKey(),
      token_in: usdc,
      token_out: xlm,
      amount_in: "1000000000",
      min_amount_out: "100000000",
    });
    const signed = signIntent(intent, kp.secret());
    const auction = ofa.openAuction(signed);

    ofa.submitBid({
      solver_id: "solver-a",
      intent_hash: signed.intent_hash,
      amount_out: "200000000",
      route: {
        execution_env: "soroban",
        hops: [],
        estimated_amount_out: "200000000",
        price_impact_bps: 10,
        inventory_required: false,
      },
      execution_env: "soroban",
      inventory_required: false,
      valid_until: Math.floor(Date.now() / 1000) + 60,
      signature: "00",
    });

    ofa.submitBid({
      solver_id: "solver-b",
      intent_hash: signed.intent_hash,
      amount_out: "300000000",
      route: {
        execution_env: "soroban",
        hops: [],
        estimated_amount_out: "300000000",
        price_impact_bps: 5,
        inventory_required: false,
      },
      execution_env: "soroban",
      inventory_required: false,
      valid_until: Math.floor(Date.now() / 1000) + 60,
      signature: "00",
    });

    const closed = ofa.closeAuction(signed.intent_hash);
    assert.equal(closed.winner?.solver_id, "solver-b");
    assert.equal(closed.status, "closed");
  });
});
