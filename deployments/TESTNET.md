# Testnet deployment

## IntentReactor

> Deploy with `scripts/deploy-reactor.sh`, then record the contract ID below.

```bash
export ADMIN_SECRET=S...
bash scripts/deploy-reactor.sh
```

Or manually:

```bash
cd contracts
stellar contract build --package intent_reactor
stellar contract deploy \
  --wasm target/wasm32v1-none/release/intent_reactor.wasm \
  --source-account YOUR_KEY \
  --network testnet
```

| Contract | Contract ID |
|----------|-------------|
| IntentReactor | `CDM7NXQ7I6TWZBFBO7RELBW3NGWTL62DB5PL4WSKXNAX3RS2ZDXC4UVJ` |

**Live demo tokens (mintable):**

| Asset | Contract ID |
|-------|-------------|
| DEMOIN | `CAGIOB4HFKRF2IT574CRFEO4RRAEYV5WPDUHRIKW2EV2G6FGNTGVBFWU` |
| DEMOOUT | `CA7NI3I5XPVLWWQNCPG5J4SJ7DR4ONHCDSKJ55CMHAJBLHHMMW75V7Z3` |

Bootstrap / refresh:

```bash
npm run contract:build
node scripts/bootstrap-demo.mjs    # deploy + write .env (skips if state exists)
node scripts/fund-demo-inventory.mjs
npm run build && npm run dev
```

Then open http://localhost:3001/swap — Live Demo banner → Get quotes → **Sign · OFA · Settle on-chain**.


Post-deploy, call `init(admin, token_in, token_out)` with testnet SAC addresses below (XLM SAC → USDC SAC corridor).

Set in `.env`:

```
REACTOR_ID=C...
NEXT_PUBLIC_REACTOR_ID=C...
```

Verify:

```bash
REACTOR_ID=C... npm run reactor:health
```

### Funded roles checklist (E2E)

| Role | Env var | Needs |
|------|---------|--------|
| Admin | `ADMIN_SECRET` | Deploy + init |
| User | `USER_SECRET_KEY` | Funded with `token_in` (XLM SAC) + friendbot XLM |
| Solver | `SOLVER_SECRET_KEY` | Funded with `token_out` (USDC SAC) + friendbot XLM for fees |

```bash
# Friendbot
curl "https://friendbot.stellar.org?addr=$USER_PUBLIC"
curl "https://friendbot.stellar.org?addr=$SOLVER_PUBLIC"
```

Then mint/transfer SAC balances as needed for the corridor size under test.

### Emergency reserve (50 XLM fallback)

Use when settlement goes wrong. No UI — invoke from terminal only.

```bash
export REACTOR_ID=C...           # deployed IntentReactor
export ADMIN_SECRET=S...         # admin key
export ADMIN_ADDRESS=G...        # admin public address
export BENEFICIARY_ADDRESS=G...  # only this address can redeem

# 1. Configure reserve (admin)
bash scripts/configure-emergency.sh

# 2. Fund reactor with 50 XLM
export FUNDER_SECRET=S...
export FUNDER_ADDRESS=G...
bash scripts/fund-emergency.sh

# 3. Redeem if needed (beneficiary only, one-time)
export BENEFICIARY_SECRET=S...
export BENEFICIARY_ADDRESS=G...
bash scripts/redeem-emergency.sh
```

## Reference assets

| Asset | ID |
|-------|-----|
| XLM SAC | `CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC` |
| USDC SAC | `CBBHRKEP5M3NUDRISGLJKGHDHX3DA2CN2AZBQY6WLVUJ7VNLGSKBDUCM` |
| USDC classic issuer | `GA5ZSEJYB37JRC5AVABIQKCNSV6TR2NBHRY4VW4HOXK4NDT5MYQU64FF` |

## E2E dry-run (no deploy)

```bash
SETTLE_DRY_RUN=true DEMO_MODE=false \
  USER_SECRET_KEY=S... SOLVER_SECRET_KEY=S... \
  npm run test:e2e:testnet
```

Proves the full API loop including `markFilled` without on-chain submit.
