/**
 * Probe IntentReactor on testnet: is_nonce_used for a random nonce (should be false).
 * Requires REACTOR_ID. Exits 0 on successful RPC read.
 */
import {
  Address,
  Contract,
  Keypair,
  TransactionBuilder,
  BASE_FEE,
  rpc,
  xdr,
  nativeToScVal,
} from "@stellar/stellar-sdk";
import { getNetworkConfig } from "../packages/shared/dist/index.js";

const REACTOR_ID = process.env.REACTOR_ID;
const SKIP = process.env.E2E_SKIP_IF_UNCONFIGURED === "1";

async function main() {
  if (!REACTOR_ID || REACTOR_ID.startsWith("_")) {
    const msg = "REACTOR_ID not set — deploy IntentReactor first (see deployments/TESTNET.md)";
    if (SKIP) {
      console.log(`SKIP: ${msg}`);
      return;
    }
    throw new Error(msg);
  }

  const cfg = getNetworkConfig("testnet");
  const rpcUrl = process.env.SOROBAN_RPC_URL ?? cfg.rpcUrl;
  const server = new rpc.Server(rpcUrl);
  const sourceSecret =
    process.env.SOLVER_SECRET_KEY ?? process.env.ADMIN_SECRET ?? Keypair.random().secret();
  const kp = Keypair.fromSecret(sourceSecret);

  // Friendbot-fund if needed for random keys — skip if account missing
  let account;
  try {
    account = await server.getAccount(kp.publicKey());
  } catch {
    console.log("Funding via friendbot…");
    await fetch(
      `https://friendbot.stellar.org?addr=${encodeURIComponent(kp.publicKey())}`,
    );
    account = await server.getAccount(kp.publicKey());
  }

  const contract = new Contract(REACTOR_ID);
  const nonce = xdr.ScVal.scvBytes(Buffer.alloc(32, 1));
  const built = new TransactionBuilder(account, {
    fee: BASE_FEE,
    networkPassphrase: cfg.passphrase,
  })
    .addOperation(
      contract.call(
        "is_nonce_used",
        Address.fromString(kp.publicKey()).toScVal(),
        nonce,
      ),
    )
    .setTimeout(30)
    .build();

  const sim = await server.simulateTransaction(built);
  if (rpc.Api.isSimulationError(sim)) {
    throw new Error(`Simulation failed: ${sim.error}`);
  }
  if (!rpc.Api.isSimulationSuccess(sim)) {
    throw new Error("Unexpected simulation response");
  }

  console.log(
    JSON.stringify({
      ok: true,
      reactor_id: REACTOR_ID,
      is_nonce_used_retval: sim.result?.retval
        ? sim.result.retval.toXDR("base64")
        : null,
      latest_ledger: (await server.getLatestLedger()).sequence,
    }),
  );
  console.log("✓ reactor-health OK");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
