#!/usr/bin/env bash
# Deploy IntentReactor to testnet and record the contract ID.
# Usage:
#   export ADMIN_SECRET=S...
#   bash scripts/deploy-reactor.sh
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT/contracts"

: "${ADMIN_SECRET:?Set ADMIN_SECRET}"
: "${NETWORK:=testnet}"

echo "Building intent_reactor…"
stellar contract build --package intent_reactor

WASM="$ROOT/contracts/target/wasm32v1-none/release/intent_reactor.wasm"
if [[ ! -f "$WASM" ]]; then
  WASM="$ROOT/contracts/target/wasm32-unknown-unknown/release/intent_reactor.wasm"
fi

echo "Deploying…"
REACTOR_ID=$(stellar contract deploy \
  --wasm "$WASM" \
  --source-account "$ADMIN_SECRET" \
  --network "$NETWORK")

echo "Deployed: $REACTOR_ID"

XLM_SAC="${XLM_SAC:-CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC}"
USDC_SAC="${USDC_SAC:-CBBHRKEP5M3NUDRISGLJKGHDHX3DA2CN2AZBQY6WLVUJ7VNLGSKBDUCM}"
ADMIN_ADDRESS=$(stellar keys address "$ADMIN_SECRET" 2>/dev/null || true)
if [[ -z "${ADMIN_ADDRESS}" ]]; then
  ADMIN_ADDRESS="${ADMIN_ADDRESS_OVERRIDE:?Set ADMIN_ADDRESS_OVERRIDE if secret is raw S...}"
fi

echo "Initializing…"
stellar contract invoke \
  --id "$REACTOR_ID" \
  --source-account "$ADMIN_SECRET" \
  --network "$NETWORK" \
  -- init \
  --admin "$ADMIN_ADDRESS" \
  --token_in "$XLM_SAC" \
  --token_out "$USDC_SAC"

echo ""
echo "Set in .env:"
echo "  REACTOR_ID=$REACTOR_ID"
echo "  NEXT_PUBLIC_REACTOR_ID=$REACTOR_ID"
echo ""
echo "Update deployments/TESTNET.md with this ID."
