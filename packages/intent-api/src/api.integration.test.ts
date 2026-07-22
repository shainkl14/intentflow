import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { Keypair } from "@stellar/stellar-sdk";
import {
  createSwapIntent,
  signIntent,
  getDefaultAssets,
} from "@stellar-intent/shared";
import { createApp } from "./app.js";
import { OrderFlowAuction } from "./ofa.js";

describe("Intent API fill confirmation", () => {
  it("rejects fill without tx_hash", async () => {
    process.env.SKIP_RPC_CONFIRM = "true";
    const ofa = new OrderFlowAuction(10);
    const { app } = createApp({
      ofa,
      listen: false,
      network: "testnet",
    });

    const kp = Keypair.random();
    const { xlm, usdc } = getDefaultAssets("testnet");
    const intent = createSwapIntent({
      signer: kp.publicKey(),
      token_in: xlm,
      token_out: usdc,
      amount_in: "1000000000",
      min_amount_out: "1",
    });
    const signed = signIntent(intent, kp.secret());
    ofa.openAuction(signed);
    ofa.submitBid({
      solver_id: "s",
      intent_hash: signed.intent_hash,
      amount_out: "100",
      route: {
        execution_env: "soroban",
        hops: [],
        estimated_amount_out: "100",
        price_impact_bps: 1,
        inventory_required: false,
      },
      execution_env: "soroban",
      inventory_required: false,
      valid_until: Math.floor(Date.now() / 1000) + 60,
      signature: "00",
    });
    ofa.closeAuction(signed.intent_hash);

    const server = app.listen(0);
    const port = (server.address() as { port: number }).port;
    try {
      const res = await fetch(
        `http://127.0.0.1:${port}/api/v1/intents/${signed.intent_hash}/fill`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({}),
        },
      );
      assert.equal(res.status, 400);
      const body = (await res.json()) as { code?: string };
      assert.equal(body.code, "MISSING_TX");
    } finally {
      server.close();
    }
  });

  it("marks filled when SKIP_RPC_CONFIRM with tx_hash", async () => {
    process.env.SKIP_RPC_CONFIRM = "true";
    const ofa = new OrderFlowAuction(10);
    const { app } = createApp({ ofa, listen: false, network: "testnet" });
    const kp = Keypair.random();
    const { xlm, usdc } = getDefaultAssets("testnet");
    const intent = createSwapIntent({
      signer: kp.publicKey(),
      token_in: xlm,
      token_out: usdc,
      amount_in: "1000000000",
      min_amount_out: "1",
    });
    const signed = signIntent(intent, kp.secret());
    ofa.openAuction(signed);
    ofa.submitBid({
      solver_id: "s",
      intent_hash: signed.intent_hash,
      amount_out: "100",
      route: {
        execution_env: "soroban",
        hops: [],
        estimated_amount_out: "100",
        price_impact_bps: 1,
        inventory_required: false,
      },
      execution_env: "soroban",
      inventory_required: false,
      valid_until: Math.floor(Date.now() / 1000) + 60,
      signature: "00",
    });
    ofa.closeAuction(signed.intent_hash);

    const server = app.listen(0);
    const port = (server.address() as { port: number }).port;
    try {
      const res = await fetch(
        `http://127.0.0.1:${port}/api/v1/intents/${signed.intent_hash}/fill`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ tx_hash: "abc123", amount_out: "100" }),
        },
      );
      assert.equal(res.status, 200);
      const body = (await res.json()) as { status: string; tx_hash: string };
      assert.equal(body.status, "filled");
      assert.equal(body.tx_hash, "abc123");
      assert.equal(ofa.getAuction(signed.intent_hash)?.status, "filled");
    } finally {
      server.close();
    }
  });

  it("rejects demo signature when DEMO_MODE=false", async () => {
    const prev = process.env.DEMO_MODE;
    process.env.DEMO_MODE = "false";
    const ofa = new OrderFlowAuction(10);
    const { app } = createApp({ ofa, listen: false, network: "testnet" });
    const server = app.listen(0);
    const port = (server.address() as { port: number }).port;
    try {
      const kp = Keypair.random();
      const { xlm, usdc } = getDefaultAssets("testnet");
      const intent = createSwapIntent({
        signer: kp.publicKey(),
        token_in: xlm,
        token_out: usdc,
        amount_in: "1000000000",
        min_amount_out: "1",
      });
      const res = await fetch(`http://127.0.0.1:${port}/api/v1/intents`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          intent,
          intent_hash: "00".repeat(32),
          signature: "demo",
          public_key: kp.publicKey(),
        }),
      });
      assert.equal(res.status, 400);
      const body = (await res.json()) as { code?: string };
      assert.equal(body.code, "BAD_SIG");
    } finally {
      server.close();
      if (prev === undefined) delete process.env.DEMO_MODE;
      else process.env.DEMO_MODE = prev;
    }
  });
});
