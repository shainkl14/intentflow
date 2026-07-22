/**
 * Fund demo user/solver with DEMOIN/DEMOOUT via classic trustlines + issuer payments.
 * SAC balances track classic balances for deployed asset contracts.
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import {
  Keypair,
  Asset,
  Operation,
  TransactionBuilder,
  Networks,
  BASE_FEE,
  Horizon,
} from "@stellar/stellar-sdk";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const STATE = JSON.parse(readFileSync(resolve(ROOT, ".demo-state.json"), "utf8"));
const HORIZON = "https://horizon-testnet.stellar.org";
const PASSPHRASE = Networks.TESTNET;

async function main() {
  const horizon = new Horizon.Server(HORIZON);
  const admin = Keypair.fromSecret(STATE.admin_secret);
  const user = Keypair.fromSecret(STATE.user_secret);
  const solver = Keypair.fromSecret(STATE.solver_secret);

  const demoIn = new Asset("DEMOIN", admin.publicKey());
  const demoOut = new Asset("DEMOOUT", admin.publicKey());

  async function ensureTrust(accountKp, asset) {
    const account = await horizon.loadAccount(accountKp.publicKey());
    const code = asset.getCode();
    const has = account.balances.some(
      (b) =>
        b.asset_type !== "native" &&
        b.asset_code === code &&
        b.asset_issuer === asset.getIssuer(),
    );
    if (has) {
      console.log(`trust ok ${accountKp.publicKey().slice(0, 6)}… ${code}`);
      return;
    }
    const tx = new TransactionBuilder(account, {
      fee: BASE_FEE,
      networkPassphrase: PASSPHRASE,
    })
      .addOperation(Operation.changeTrust({ asset }))
      .setTimeout(180)
      .build();
    tx.sign(accountKp);
    const res = await horizon.submitTransaction(tx);
    console.log(`trustline ${code} → ${accountKp.publicKey().slice(0, 6)}… ${res.hash}`);
  }

  async function pay(to, asset, amount) {
    const account = await horizon.loadAccount(admin.publicKey());
    const tx = new TransactionBuilder(account, {
      fee: BASE_FEE,
      networkPassphrase: PASSPHRASE,
    })
      .addOperation(
        Operation.payment({
          destination: to,
          asset,
          amount,
        }),
      )
      .setTimeout(180)
      .build();
    tx.sign(admin);
    const res = await horizon.submitTransaction(tx);
    console.log(`pay ${amount} ${asset.getCode()} → ${to.slice(0, 6)}… ${res.hash}`);
  }

  await ensureTrust(user, demoIn);
  await ensureTrust(user, demoOut);
  await ensureTrust(solver, demoIn);
  await ensureTrust(solver, demoOut);

  // Classic amounts are human decimal strings
  await pay(user.publicKey(), demoIn, "1000");
  await pay(solver.publicKey(), demoOut, "1000");
  await pay(user.publicKey(), demoOut, "100");
  await pay(solver.publicKey(), demoIn, "100");

  STATE.funded = true;
  writeFileSync(resolve(ROOT, ".demo-state.json"), JSON.stringify(STATE, null, 2));
  console.log("✓ Demo inventory funded");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
