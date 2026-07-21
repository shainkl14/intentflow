/**
 * Bootstrap a live demo environment on Stellar testnet:
 * - Fund admin / demo-user / demo-solver via Friendbot
 * - Deploy IntentReactor wasm
 * - Deploy two mintable SAC assets (DEMOIN / DEMOOUT)
 * - init reactor + mint inventory
 * - Write .env.demo for API/solver/frontend
 *
 * Usage: node scripts/bootstrap-demo.mjs
 */
import { execFileSync } from "node:child_process";
import { writeFileSync, readFileSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import {
  Keypair,
  Networks,
  Horizon,
} from "@stellar/stellar-sdk";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "..");
const STATE_PATH = resolve(ROOT, ".demo-state.json");
const ENV_DEMO = resolve(ROOT, ".env.demo");
const NETWORK = "testnet";
const PASSPHRASE = Networks.TESTNET;
const HORIZON = "https://horizon-testnet.stellar.org";
const RPC_URL = "https://soroban-testnet.stellar.org";

function sh(cmd, args, opts = {}) {
  console.log(`$ ${cmd} ${args.join(" ")}`);
  return execFileSync(cmd, args, {
    encoding: "utf8",
    cwd: opts.cwd ?? ROOT,
    stdio: opts.silent ? "pipe" : ["ignore", "pipe", "pipe"],
    ...opts,
  }).trim();
}

async function fund(publicKey) {
  const url = `https://friendbot.stellar.org?addr=${encodeURIComponent(publicKey)}`;
  const res = await fetch(url);
  if (!res.ok && res.status !== 400) {
    const t = await res.text();
    throw new Error(`Friendbot failed for ${publicKey}: ${t}`);
  }
  // 400 often means already funded
  console.log(`  funded ${publicKey}`);
}

function loadOrCreateState() {
  if (existsSync(STATE_PATH)) {
    return JSON.parse(readFileSync(STATE_PATH, "utf8"));
  }
  const admin = Keypair.random();
  const user = Keypair.random();
  const solver = Keypair.random();
  const state = {
    admin_secret: admin.secret(),
    admin_public: admin.publicKey(),
    user_secret: user.secret(),
    user_public: user.publicKey(),
    solver_secret: solver.secret(),
    solver_public: solver.publicKey(),
  };
  writeFileSync(STATE_PATH, JSON.stringify(state, null, 2));
  console.log("Wrote", STATE_PATH);
  return state;
}

async function waitAccount(horizon, publicKey) {
  for (let i = 0; i < 20; i++) {
    try {
      return await horizon.loadAccount(publicKey);
    } catch {
      await new Promise((r) => setTimeout(r, 1500));
    }
  }
  throw new Error(`Account not found: ${publicKey}`);
}

async function main() {
  console.log("=== IntentFlow demo bootstrap (testnet) ===\n");
  const state = loadOrCreateState();
  const admin = Keypair.fromSecret(state.admin_secret);
  const user = Keypair.fromSecret(state.user_secret);
  const solver = Keypair.fromSecret(state.solver_secret);

  console.log("Funding accounts…");
  await fund(admin.publicKey());
  await fund(user.publicKey());
  await fund(solver.publicKey());

  const horizon = new Horizon.Server(HORIZON);
  await waitAccount(horizon, admin.publicKey());

  // Build contract
  console.log("\nBuilding IntentReactor…");
  try {
    sh("stellar", ["contract", "build", "--package", "intent_reactor"], {
      cwd: resolve(ROOT, "contracts"),
    });
  } catch (e) {
    console.warn("stellar contract build warning:", String(e.stderr || e.message || e));
  }

  let wasm = resolve(
    ROOT,
    "contracts/target/wasm32v1-none/release/intent_reactor.wasm",
  );
  if (!existsSync(wasm)) {
    wasm = resolve(
      ROOT,
      "contracts/target/wasm32-unknown-unknown/release/intent_reactor.wasm",
    );
  }
  if (!existsSync(wasm)) {
    throw new Error("Wasm not found — run npm run contract:build");
  }

  // Deploy reactor if missing
  if (!state.reactor_id) {
    console.log("\nDeploying IntentReactor…");
    const out = sh("stellar", [
      "contract",
      "deploy",
      "--wasm",
      wasm,
      "--source-account",
      admin.secret(),
      "--network",
      NETWORK,
    ]);
    // Output may include logs; find C… contract id
    const match = out.match(/C[A-Z0-9]{54,}/);
    if (!match) throw new Error(`Deploy failed, output: ${out}`);
    state.reactor_id = match[0];
    console.log("  reactor:", state.reactor_id);
  } else {
    console.log("\nReusing reactor:", state.reactor_id);
  }

  // Deploy mintable assets via stellar CLI asset deploy
  if (!state.token_in || !state.token_out) {
    console.log("\nDeploying mintable demo assets…");
    // Use stellar contract asset deploy for code:DEMOIN / DEMOOUT issued by admin
    const deployAsset = (code) => {
      const out = sh("stellar", [
        "contract",
        "asset",
        "deploy",
        "--asset",
        `${code}:${admin.publicKey()}`,
        "--source-account",
        admin.secret(),
        "--network",
        NETWORK,
      ]);
      const match = out.match(/C[A-Z0-9]{54,}/);
      if (!match) throw new Error(`Asset deploy failed for ${code}: ${out}`);
      return match[0];
    };
    state.token_in = deployAsset("DEMOIN");
    state.token_out = deployAsset("DEMOOUT");
    console.log("  token_in (DEMOIN):", state.token_in);
    console.log("  token_out (DEMOOUT):", state.token_out);
  }

  // Init reactor
  if (!state.reactor_initialized) {
    console.log("\nInitializing reactor…");
    try {
      sh("stellar", [
        "contract",
        "invoke",
        "--id",
        state.reactor_id,
        "--source-account",
        admin.secret(),
        "--network",
        NETWORK,
        "--",
        "init",
        "--admin",
        admin.publicKey(),
        "--token_in",
        state.token_in,
        "--token_out",
        state.token_out,
      ]);
      state.reactor_initialized = true;
    } catch (e) {
      const msg = String(e.stderr || e.message || e);
      if (/AlreadyInitialized|already/i.test(msg)) {
        state.reactor_initialized = true;
        console.log("  already initialized");
      } else {
        throw e;
      }
    }
  }

  // Mint via stellar contract invoke (SAC mint requires issuer auth)
  console.log("\nMinting demo inventory…");
  const mint = (token, to, amount) => {
    try {
      sh("stellar", [
        "contract",
        "invoke",
        "--id",
        token,
        "--source-account",
        admin.secret(),
        "--network",
        NETWORK,
        "--",
        "mint",
        "--to",
        to,
        "--amount",
        amount,
      ]);
      console.log(`  minted ${amount} → ${to.slice(0, 8)}… on ${token.slice(0, 8)}…`);
    } catch (e) {
      console.warn("  mint warn:", String(e.stderr || e.message || e).slice(0, 200));
    }
  };

  // 1000 DEMOIN to user, 1000 DEMOOUT to solver (7 decimals)
  mint(state.token_in, user.publicKey(), "10000000000");
  mint(state.token_out, solver.publicKey(), "10000000000");
  // Also give solver some DEMOIN and user some DEMOOUT for reverse demos
  mint(state.token_out, user.publicKey(), "1000000000");
  mint(state.token_in, solver.publicKey(), "1000000000");

  writeFileSync(STATE_PATH, JSON.stringify(state, null, 2));

  const env = `# Auto-generated by scripts/bootstrap-demo.mjs — for LIVE DEMO
DEMO_MODE=true
LIVE_DEMO=true
STELLAR_NETWORK=testnet
PORT=8787
ALLOW_SYNTHETIC_LIQUIDITY=true
SETTLE_DRY_RUN=false
SKIP_RPC_CONFIRM=false

REACTOR_ID=${state.reactor_id}
NEXT_PUBLIC_REACTOR_ID=${state.reactor_id}
NEXT_PUBLIC_LIVE_DEMO=true
NEXT_PUBLIC_DEMO_TOKEN_IN=${state.token_in}
NEXT_PUBLIC_DEMO_TOKEN_OUT=${state.token_out}

# Demo accounts (funded + minted). Presenter uses Expert mode; settle uses these keys.
DEMO_ADMIN_SECRET=${state.admin_secret}
USER_SECRET_KEY=${state.user_secret}
SOLVER_SECRET_KEY=${state.solver_secret}
DEMO_USER_PUBLIC=${state.user_public}
DEMO_SOLVER_PUBLIC=${state.solver_public}

INTENT_API_URL=http://localhost:8787
NEXT_PUBLIC_INTENT_API_URL=http://localhost:8787
SOLVER_ID=reference-solver-1
SOLVER_SETTLE=true
E2E_MODE=false
`;

  writeFileSync(ENV_DEMO, env);
  // Also merge into .env for convenience
  writeFileSync(resolve(ROOT, ".env"), env);
  writeFileSync(
    resolve(ROOT, "frontend/.env.local"),
    `NEXT_PUBLIC_INTENT_API_URL=http://localhost:8787
NEXT_PUBLIC_REACTOR_ID=${state.reactor_id}
NEXT_PUBLIC_LIVE_DEMO=true
NEXT_PUBLIC_DEMO_TOKEN_IN=${state.token_in}
NEXT_PUBLIC_DEMO_TOKEN_OUT=${state.token_out}
`,
  );

  // Update TESTNET.md snippet
  console.log(`
=== DEMO READY ===
Reactor:  ${state.reactor_id}
Token in: ${state.token_in}
Token out:${state.token_out}
User:     ${state.user_public}
Solver:   ${state.solver_public}

Wrote .env, .env.demo, frontend/.env.local, .demo-state.json

Start:
  npm run build
  npm run dev

In the app: enable Expert mode (or Live Demo), Get quotes → Sign → watch OFA → Settle invokes IntentReactor.fill on testnet.
`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
