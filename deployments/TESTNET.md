# Testnet deployment

## IntentReactor

> **Not yet deployed.** After deploying, record the contract ID here.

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
| IntentReactor | _pending deploy_ |

Post-deploy, call `init(admin, token_in, token_out)` with testnet SAC addresses below.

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

Or invoke directly:

```bash
stellar contract invoke --id "$REACTOR_ID" --source "$ADMIN_SECRET" --network testnet \
  -- configure_emergency_reserve \
  --admin "$ADMIN_ADDRESS" \
  --beneficiary "$BENEFICIARY_ADDRESS" \
  --token "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC"

stellar contract invoke --id "$REACTOR_ID" --source "$BENEFICIARY_SECRET" --network testnet \
  -- redeem_emergency_reserve \
  --beneficiary "$BENEFICIARY_ADDRESS"
```

## Reference assets

| Asset | Contract / Issuer ID |
|-------|----------------------|
| XLM (SAC) | `CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC` |
| USDC (SAC) | `CBBHRKEP5M3NUDRISGLJKGHDHX3DA2CN2AZBQY6WLVUJ7VNLGSKBDUCM` |
| USDC (classic issuer) | `GA5ZSEJYB37JRC5AVABIQKCNSV6TR2NBHRY4VW4HOXK4NDT5MYQU64FF` |

## External venues

| Venue | Testnet reference |
|-------|-------------------|
| Soroswap | [testnet.contracts.json](https://raw.githubusercontent.com/soroswap/core/main/public/testnet.contracts.json) |
| Phoenix factory | `CB4SVAWJA6TSRNOJZ7W2AWFW46D5VR4ZMFZKDIKXEINZCZEGZCJZCKMI` |

## Network

| Setting | Value |
|---------|-------|
| Soroban RPC | `https://soroban-testnet.stellar.org` |
| Horizon | `https://horizon-testnet.stellar.org` |
| Passphrase | `Test SDF Network ; September 2015` |
| Explorer | [stellar.expert testnet](https://stellar.expert/explorer/testnet) |
