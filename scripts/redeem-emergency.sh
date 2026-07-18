#!/usr/bin/env bash
set -euo pipefail
# Redeem the one-time 50 XLM emergency reserve from IntentReactor.
#
# Required env:
#   REACTOR_ID              deployed IntentReactor contract ID (C...)
#   BENEFICIARY_SECRET      secret for the configured beneficiary address
#
# Optional env:
#   SOROBAN_RPC_URL
#   STELLAR_NETWORK_PASSPHRASE

: "${REACTOR_ID:?Set REACTOR_ID}"
: "${BENEFICIARY_SECRET:?Set BENEFICIARY_SECRET}"
: "${BENEFICIARY_ADDRESS:?Set BENEFICIARY_ADDRESS}"

RPC="${SOROBAN_RPC_URL:-https://soroban-testnet.stellar.org}"
PASSPHRASE="${STELLAR_NETWORK_PASSPHRASE:-Test SDF Network ; September 2015}"

stellar contract invoke \
  --id "$REACTOR_ID" \
  --source "$BENEFICIARY_SECRET" \
  --rpc-url "$RPC" \
  --network-passphrase "$PASSPHRASE" \
  -- redeem_emergency_reserve \
  --beneficiary "$BENEFICIARY_ADDRESS"

echo "Redeemed 50 XLM emergency reserve to $BENEFICIARY_ADDRESS"
