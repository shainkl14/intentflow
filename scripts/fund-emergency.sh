#!/usr/bin/env bash
set -euo pipefail
# Send 50 XLM (SAC) to the IntentReactor contract so the emergency reserve can be redeemed.
#
# Required env:
#   REACTOR_ID     deployed IntentReactor contract ID (C...)
#   FUNDER_SECRET  account secret that holds XLM
#
# Optional env:
#   XLM_SAC        defaults to testnet XLM SAC
#   SOROBAN_RPC_URL
#   STELLAR_NETWORK_PASSPHRASE

: "${REACTOR_ID:?Set REACTOR_ID}"
: "${FUNDER_SECRET:?Set FUNDER_SECRET}"
: "${FUNDER_ADDRESS:?Set FUNDER_ADDRESS}"

XLM_SAC="${XLM_SAC:-CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC}"
RPC="${SOROBAN_RPC_URL:-https://soroban-testnet.stellar.org}"
PASSPHRASE="${STELLAR_NETWORK_PASSPHRASE:-Test SDF Network ; September 2015}"
AMOUNT="500000000"

stellar contract invoke \
  --id "$XLM_SAC" \
  --source "$FUNDER_SECRET" \
  --rpc-url "$RPC" \
  --network-passphrase "$PASSPHRASE" \
  -- transfer \
  --from "$FUNDER_ADDRESS" \
  --to "$REACTOR_ID" \
  --amount "$AMOUNT"

echo "Funded $REACTOR_ID with 50 XLM for emergency reserve."
