import { createHash, randomBytes } from "node:crypto";
import { Keypair } from "@stellar/stellar-sdk";
import type { AuctionState, SignedIntent, SolverBid } from "@stellar-intent/shared";

export type { AuctionState };

export interface InventoryPosition {
  asset_id: string;
  balance: bigint;
  reserved: bigint;
}

export class OrderFlowAuction {
  private auctions = new Map<string, AuctionState>();
  private inventory = new Map<string, InventoryPosition>();
  private defaultDurationSec: number;

  constructor(defaultDurationSec = 5) {
    this.defaultDurationSec = defaultDurationSec;
  }

  /** Opens an auction. Caller (Intent API) is responsible for signature checks. */
  openAuction(signed: SignedIntent): AuctionState {
    if (this.auctions.has(signed.intent_hash)) {
      throw new Error("Auction already open for this intent");
    }
    const duration =
      signed.intent.auction_duration_sec ?? this.defaultDurationSec;
    const now = Math.floor(Date.now() / 1000);
    const state: AuctionState = {
      intent_hash: signed.intent_hash,
      signed_intent: signed,
      bids: [],
      winner: null,
      status: "open",
      opened_at: now,
      closes_at: now + duration,
    };
    this.auctions.set(signed.intent_hash, state);
    return state;
  }

  submitBid(bid: SolverBid): AuctionState {
    const auction = this.auctions.get(bid.intent_hash);
    if (!auction) throw new Error("Auction not found");
    if (auction.status !== "open") throw new Error("Auction closed");
    const now = Math.floor(Date.now() / 1000);
    if (now > auction.closes_at) {
      auction.status = "expired";
      throw new Error("Auction expired");
    }

    if (bid.inventory_required && !this.canCoverInventory(bid)) {
      throw new Error("Solver lacks inventory for hybrid route");
    }

    // Replace prior bid from the same solver.
    auction.bids = auction.bids.filter((b) => b.solver_id !== bid.solver_id);
    auction.bids.push(bid);
    return auction;
  }

  closeAuction(intentHash: string): AuctionState {
    const auction = this.auctions.get(intentHash);
    if (!auction) throw new Error("Auction not found");
    if (auction.status === "closed" || auction.status === "filled") {
      return auction;
    }

    const intent = auction.signed_intent.intent;
    const minOut = BigInt(intent.min_amount_out ?? "0");

    const validBids = auction.bids.filter(
      (b) => BigInt(b.amount_out) >= minOut,
    );

    validBids.sort((a, b) => {
      const diff = BigInt(b.amount_out) - BigInt(a.amount_out);
      if (diff !== 0n) return diff > 0n ? 1 : -1;
      return a.valid_until - b.valid_until;
    });

    auction.winner = validBids[0] ?? null;
    auction.status = "closed";

    if (auction.winner?.inventory_required) {
      const lastHop = auction.winner.route.hops[auction.winner.route.hops.length - 1];
      if (lastHop) {
        this.reserveInventory(lastHop.token_out, BigInt(lastHop.amount_out));
      }
    }

    return auction;
  }

  markFilled(intentHash: string, meta?: { tx_hash?: string; amount_out?: string }): void {
    const auction = this.auctions.get(intentHash);
    if (!auction) return;
    auction.status = "filled";
    if (meta?.tx_hash) auction.tx_hash = meta.tx_hash;
    if (meta?.amount_out) auction.fill_amount_out = meta.amount_out;
  }

  markFailed(intentHash: string, reason?: string): void {
    const auction = this.auctions.get(intentHash);
    if (!auction) return;
    auction.status = "failed";
    if (reason) auction.fail_reason = reason;
  }

  getAuction(intentHash: string): AuctionState | undefined {
    return this.auctions.get(intentHash);
  }

  /** All auctions, newest first. Optional status filter. */
  listAuctions(status?: AuctionState["status"]): AuctionState[] {
    const all = [...this.auctions.values()].sort(
      (a, b) => b.opened_at - a.opened_at,
    );
    return status ? all.filter((a) => a.status === status) : all;
  }

  /** Solver inventory for hybrid cross-venue routes */
  setInventory(assetId: string, balance: bigint): void {
    this.inventory.set(assetId, {
      asset_id: assetId,
      balance,
      reserved: 0n,
    });
  }

  reserveInventory(assetId: string, amount: bigint): boolean {
    const pos = this.inventory.get(assetId);
    if (!pos || pos.balance - pos.reserved < amount) return false;
    pos.reserved += amount;
    return true;
  }

  releaseInventory(assetId: string, amount: bigint): void {
    const pos = this.inventory.get(assetId);
    if (pos) pos.reserved = pos.reserved > amount ? pos.reserved - amount : 0n;
  }

  private canCoverInventory(bid: SolverBid): boolean {
    if (!bid.inventory_required) return true;
    const lastHop = bid.route.hops[bid.route.hops.length - 1];
    if (!lastHop) return false;
    const needed = BigInt(lastHop.amount_out);
    const pos = this.inventory.get(lastHop.token_out);
    return pos !== undefined && pos.balance - pos.reserved >= needed;
  }

  getInventory(): InventoryPosition[] {
    return [...this.inventory.values()];
  }
}

export function signSolverBid(
  bid: Omit<SolverBid, "signature">,
  secretKey: string,
): SolverBid {
  const kp = Keypair.fromSecret(secretKey);
  const payload = JSON.stringify({
    solver_id: bid.solver_id,
    intent_hash: bid.intent_hash,
    amount_out: bid.amount_out,
    route: bid.route,
  });
  const hash = createHash("sha256").update(payload).digest();
  const sig = kp.sign(hash);
  return { ...bid, signature: sig.toString("hex") };
}

export function generateNonce(): string {
  return randomBytes(32).toString("hex");
}
