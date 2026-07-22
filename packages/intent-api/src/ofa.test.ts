import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { OrderFlowAuction } from "./ofa.js";
import { createSwapIntent, signIntent } from "@stellar-intent/shared";
import { getDefaultAssets } from "@stellar-intent/shared";
import { Keypair } from "@stellar/stellar-sdk";

function makeSigned(overrides: { min_amount_out?: string; auction_duration_sec?: number } = {}) {
  const kp = Keypair.random();
  const { xlm, usdc } = getDefaultAssets("testnet");
  const intent = createSwapIntent({
    signer: kp.publicKey(),
    token_in: usdc,
    token_out: xlm,
    amount_in: "1000000000",
    min_amount_out: overrides.min_amount_out ?? "100000000",
    auction_duration_sec: overrides.auction_duration_sec,
  });
  return { kp, signed: signIntent(intent, kp.secret()) };
}

function bid(
  intentHash: string,
  solverId: string,
  amountOut: string,
  opts: { inventory_required?: boolean; valid_until?: number; hops?: unknown[] } = {},
) {
  return {
    solver_id: solverId,
    intent_hash: intentHash,
    amount_out: amountOut,
    route: {
      execution_env: "soroban" as const,
      hops: (opts.hops as never[]) ?? [],
      estimated_amount_out: amountOut,
      price_impact_bps: 10,
      inventory_required: opts.inventory_required ?? false,
    },
    execution_env: "soroban" as const,
    inventory_required: opts.inventory_required ?? false,
    valid_until: opts.valid_until ?? Math.floor(Date.now() / 1000) + 60,
    signature: "00",
  };
}

describe("OrderFlowAuction", () => {
  it("selects highest bid above min_out", () => {
    const ofa = new OrderFlowAuction(10);
    const { signed } = makeSigned();
    ofa.openAuction(signed);

    ofa.submitBid(bid(signed.intent_hash, "solver-a", "200000000"));
    ofa.submitBid(bid(signed.intent_hash, "solver-b", "300000000"));

    const closed = ofa.closeAuction(signed.intent_hash);
    assert.equal(closed.winner?.solver_id, "solver-b");
    assert.equal(closed.status, "closed");
  });

  it("rejects bids below min_amount_out when closing", () => {
    const ofa = new OrderFlowAuction(10);
    const { signed } = makeSigned({ min_amount_out: "500000000" });
    ofa.openAuction(signed);
    ofa.submitBid(bid(signed.intent_hash, "solver-low", "100000000"));
    const closed = ofa.closeAuction(signed.intent_hash);
    assert.equal(closed.winner, null);
    assert.equal(closed.status, "closed");
  });

  it("tie-breaks equal amount_out by earlier valid_until", () => {
    const ofa = new OrderFlowAuction(10);
    const { signed } = makeSigned();
    ofa.openAuction(signed);
    const now = Math.floor(Date.now() / 1000);
    ofa.submitBid(
      bid(signed.intent_hash, "solver-late", "250000000", { valid_until: now + 120 }),
    );
    ofa.submitBid(
      bid(signed.intent_hash, "solver-early", "250000000", { valid_until: now + 30 }),
    );
    const closed = ofa.closeAuction(signed.intent_hash);
    assert.equal(closed.winner?.solver_id, "solver-early");
  });

  it("rejects bid after auction expiry", () => {
    const ofa = new OrderFlowAuction(1);
    const { signed } = makeSigned({ auction_duration_sec: 0 });
    ofa.openAuction(signed);
    // Force closes_at into the past
    const auction = ofa.getAuction(signed.intent_hash)!;
    (auction as { closes_at: number }).closes_at = Math.floor(Date.now() / 1000) - 1;
    assert.throws(
      () => ofa.submitBid(bid(signed.intent_hash, "late", "200000000")),
      /expired/i,
    );
  });

  it("rejects hybrid bid without inventory", () => {
    const ofa = new OrderFlowAuction(10);
    const { signed } = makeSigned();
    ofa.openAuction(signed);
    assert.throws(
      () =>
        ofa.submitBid(
          bid(signed.intent_hash, "hybrid", "200000000", {
            inventory_required: true,
            hops: [
              {
                venue: "hybrid",
                pool_or_path: "x",
                token_in: "a",
                token_out: "missing-asset",
                amount_in: "1",
                amount_out: "200000000",
              },
            ],
          }),
        ),
      /inventory/i,
    );
  });

  it("markFilled and markFailed transition status", () => {
    const ofa = new OrderFlowAuction(10);
    const { signed } = makeSigned();
    ofa.openAuction(signed);
    ofa.submitBid(bid(signed.intent_hash, "s", "200000000"));
    ofa.closeAuction(signed.intent_hash);
    ofa.markFilled(signed.intent_hash);
    assert.equal(ofa.getAuction(signed.intent_hash)?.status, "filled");

    const { signed: s2 } = makeSigned();
    ofa.openAuction(s2);
    ofa.closeAuction(s2.intent_hash);
    ofa.markFailed(s2.intent_hash, "settle_timeout");
    assert.equal(ofa.getAuction(s2.intent_hash)?.status, "failed");
  });
});
