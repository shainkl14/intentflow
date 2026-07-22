import {
  Address,
  BASE_FEE,
  Contract,
  Keypair,
  nativeToScVal,
  rpc,
  TransactionBuilder,
  xdr,
  authorizeEntry,
  StrKey,
} from "@stellar/stellar-sdk";
import {
  getNetworkConfig,
  type SignedIntent,
  type StellarNetwork,
} from "@stellar-intent/shared";

const { assembleTransaction } = rpc;
export interface SettleParams {
  signedIntent: SignedIntent;
  amountOut: string;
  intentHashHex: string;
  userSecret: string;
  solverSecret: string;
  reactorId: string;
  network?: StellarNetwork;
  rpcUrl?: string;
}

export interface SettleResult {
  ok: boolean;
  tx_hash?: string;
  amount_out?: string;
  error?: string;
  dry_run?: boolean;
}

function hexToBytes(hex: string): Buffer {
  const clean = (hex.startsWith("0x") ? hex.slice(2) : hex)
    .padStart(64, "0")
    .slice(0, 64);
  return Buffer.from(clean, "hex");
}

function bytesN32(hex: string): xdr.ScVal {
  return xdr.ScVal.scvBytes(hexToBytes(hex));
}

function accountIdToPublicKey(accountId: xdr.AccountId): string {
  return StrKey.encodeEd25519PublicKey(accountId.value());
}

async function authorizeAll(
  entries: xdr.SorobanAuthorizationEntry[],
  signers: Keypair[],
  validUntilLedger: number,
  networkPassphrase: string,
): Promise<xdr.SorobanAuthorizationEntry[]> {
  const out: xdr.SorobanAuthorizationEntry[] = [];
  for (const entry of entries) {
    if (
      entry.credentials().switch() !==
      xdr.SorobanCredentialsType.sorobanCredentialsAddress()
    ) {
      out.push(entry);
      continue;
    }
    const pk = accountIdToPublicKey(
      entry.credentials().address().address().accountId(),
    );
    const signer = signers.find((s) => s.publicKey() === pk);
    if (!signer) throw new Error(`No signer for auth address ${pk}`);
    out.push(
      await authorizeEntry(entry, signer, validUntilLedger, networkPassphrase),
    );
  }
  return out;
}

/**
 * Inventory-style IntentReactor.fill: user + solver authorize; solver is tx source.
 * SETTLE_DRY_RUN=true or placeholder reactorId → dry-run hash (no chain).
 */
export async function settleIntentFill(
  params: SettleParams,
): Promise<SettleResult> {
  const dry =
    process.env.SETTLE_DRY_RUN === "true" ||
    !params.reactorId ||
    params.reactorId === "_pending" ||
    params.reactorId.startsWith("_");

  if (dry) {
    return {
      ok: true,
      tx_hash: `dry_${params.intentHashHex.slice(0, 16)}`,
      amount_out: params.amountOut,
      dry_run: true,
    };
  }

  const network = params.network ?? "testnet";
  const cfg = getNetworkConfig(network);
  const rpcUrl = params.rpcUrl ?? process.env.SOROBAN_RPC_URL ?? cfg.rpcUrl;
  const server = new rpc.Server(rpcUrl, {
    allowHttp: rpcUrl.startsWith("http://"),
  });

  const userKp = Keypair.fromSecret(params.userSecret);
  const solverKp = Keypair.fromSecret(params.solverSecret);

  if (params.signedIntent.public_key !== userKp.publicKey()) {
    return {
      ok: false,
      error: "USER_SECRET_KEY does not match intent public_key",
    };
  }

  const intent = params.signedIntent.intent;
  const amountIn = BigInt(intent.amount_in ?? "0");
  const minOut = BigInt(params.amountOut);
  if (amountIn <= 0n || minOut <= 0n) {
    return { ok: false, error: "Invalid amounts" };
  }

  try {
    const latest = await server.getLatestLedger();
    const account = await server.getAccount(solverKp.publicKey());
    const contract = new Contract(params.reactorId);

    const built = new TransactionBuilder(account, {
      fee: BASE_FEE,
      networkPassphrase: cfg.passphrase,
    })
      .addOperation(
        contract.call(
          "fill",
          Address.fromString(userKp.publicKey()).toScVal(),
          Address.fromString(solverKp.publicKey()).toScVal(),
          bytesN32(params.intentHashHex),
          bytesN32(intent.nonce),
          nativeToScVal(amountIn, { type: "i128" }),
          nativeToScVal(minOut, { type: "i128" }),
          nativeToScVal(latest.sequence + 200, { type: "u32" }),
        ),
      )
      .setTimeout(180)
      .build();

    const sim = await server.simulateTransaction(built);
    if (rpc.Api.isSimulationError(sim)) {
      return { ok: false, error: `Simulation error: ${sim.error}` };
    }
    if (!rpc.Api.isSimulationSuccess(sim)) {
      return { ok: false, error: "Unexpected simulation response" };
    }

    if (sim.result?.auth?.length) {
      sim.result.auth = await authorizeAll(
        sim.result.auth,
        [userKp, solverKp],
        latest.sequence + 50,
        cfg.passphrase,
      );
    }

    const prepared = assembleTransaction(built, sim).build();
    prepared.sign(solverKp);

    const send = await server.sendTransaction(prepared);
    if (send.status === "ERROR") {
      return { ok: false, error: "sendTransaction ERROR", tx_hash: send.hash };
    }

    const polled = await server.pollTransaction(send.hash, {
      attempts: 40,
      sleepStrategy: () => 1500,
    });

    if (polled.status === rpc.Api.GetTransactionStatus.SUCCESS) {
      return {
        ok: true,
        tx_hash: send.hash,
        amount_out: params.amountOut,
      };
    }

    return {
      ok: false,
      tx_hash: send.hash,
      error: `Transaction status ${polled.status}`,
    };
  } catch (e) {
    const msg = String(e);
    if (/nonce|already|consumed/i.test(msg)) {
      return {
        ok: true,
        tx_hash: `idempotent_${params.intentHashHex.slice(0, 12)}`,
        amount_out: params.amountOut,
      };
    }
    return { ok: false, error: msg };
  }
}

export function parseBytes32Hex(hex: string): Buffer {
  return hexToBytes(hex);
}
