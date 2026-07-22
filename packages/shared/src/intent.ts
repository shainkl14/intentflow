import { createHash, randomBytes } from "node:crypto";
import { Keypair } from "@stellar/stellar-sdk";
import type { SignedIntent, SwapIntent } from "./types.js";
import { getNetworkConfig } from "./network.js";

/** SEP-53 domain separator for off-chain message signatures. */
export const SEP53_PREFIX = "Stellar Signed Message:\n";

export function canonicalizeIntent(intent: SwapIntent): string {
  const sorted = JSON.stringify(intent, Object.keys(intent).sort());
  return sorted;
}

export function hashIntent(intent: SwapIntent): string {
  const bytes = Buffer.from(canonicalizeIntent(intent), "utf8");
  return createHash("sha256").update(bytes).digest("hex");
}

/** Canonical SEP-53 payload: prefix || UTF-8(message). */
export function encodeSep53Message(message: string | Buffer): Buffer {
  const prefix = Buffer.from(SEP53_PREFIX, "utf8");
  const body = typeof message === "string" ? Buffer.from(message, "utf8") : message;
  return Buffer.concat([prefix, body]);
}

/** SHA-256 of the SEP-53 encoded message (what wallets sign). */
export function sep53MessageHash(message: string | Buffer): Buffer {
  return createHash("sha256").update(encodeSep53Message(message)).digest();
}

/**
 * Normalize a wallet/API signature to 64-byte hex.
 * Accepts hex or base64 (Freighter / SEP-43 return base64).
 */
export function normalizeSignatureHex(signature: string): string | null {
  const trimmed = signature.trim();
  if (/^[0-9a-fA-F]{128}$/.test(trimmed)) {
    return trimmed.toLowerCase();
  }
  try {
    const buf = Buffer.from(trimmed, "base64");
    if (buf.length === 64) return buf.toString("hex");
  } catch {
    /* not base64 */
  }
  return null;
}

export function signIntent(intent: SwapIntent, secretKey: string): SignedIntent {
  const kp = Keypair.fromSecret(secretKey);
  const intent_hash = hashIntent(intent);
  // Sign the SEP-53 hash of the hex intent hash so wallet signMessage() verifies the same way.
  const sig = kp.sign(sep53MessageHash(intent_hash));
  return {
    intent,
    intent_hash,
    signature: sig.toString("hex"),
    public_key: kp.publicKey(),
  };
}

export function verifySignedIntent(signed: SignedIntent): boolean {
  try {
    const expected = hashIntent(signed.intent);
    if (expected !== signed.intent_hash) return false;
    if (signed.intent.signer !== signed.public_key) return false;

    const sigHex = normalizeSignatureHex(signed.signature);
    if (!sigHex) return false;

    const kp = Keypair.fromPublicKey(signed.public_key);
    return kp.verify(sep53MessageHash(signed.intent_hash), Buffer.from(sigHex, "hex"));
  } catch {
    // Keypair.verify throws on wrong-length signatures; treat as invalid.
    return false;
  }
}

export function createSwapIntent(params: {
  signer: string;
  token_in: SwapIntent["token_in"];
  token_out: SwapIntent["token_out"];
  amount_in: string;
  min_amount_out: string;
  deadline_sec?: number;
  auction_duration_sec?: number;
  network?: "testnet" | "mainnet";
}): SwapIntent {
  const network = getNetworkConfig(params.network);
  const deadline =
    params.deadline_sec ?? Math.floor(Date.now() / 1000) + 300;
  return {
    version: "1.0.0",
    chain_id: network.chainId,
    signer: params.signer,
    token_in: params.token_in,
    token_out: params.token_out,
    trade_type: "EXACT_IN",
    amount_in: params.amount_in,
    min_amount_out: params.min_amount_out,
    deadline,
    nonce: randomBytes(32).toString("hex"),
    ...(params.auction_duration_sec !== undefined
      ? { auction_duration_sec: params.auction_duration_sec }
      : {}),
  };
}

export function isIntentExpired(intent: SwapIntent, nowSec = Math.floor(Date.now() / 1000)): boolean {
  return nowSec >= intent.deadline;
}
