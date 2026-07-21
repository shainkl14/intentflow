import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { Keypair } from "@stellar/stellar-sdk";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const user = Keypair.random();
const solver = Keypair.random();

const env = {
  ...process.env,
  USER_SECRET_KEY: user.secret(),
  SOLVER_SECRET_KEY: solver.secret(),
  SETTLE_DRY_RUN: "true",
  DEMO_MODE: "false",
  INTENT_API_URL: process.env.INTENT_API_URL ?? "http://127.0.0.1:8787",
  E2E_AUCTION_SEC: process.env.E2E_AUCTION_SEC ?? "8",
  ALLOW_SYNTHETIC_LIQUIDITY: process.env.ALLOW_SYNTHETIC_LIQUIDITY ?? "true",
};

console.log("Running E2E dry-run with ephemeral keys…");
const child = spawn(process.execPath, ["scripts/e2e-settle-testnet.mjs"], {
  env,
  stdio: "inherit",
  cwd: root,
});
child.on("exit", (code) => process.exit(code ?? 1));
