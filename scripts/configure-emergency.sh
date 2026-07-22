#!/usr/bin/env bash
set -euo pipefail
# Configure the 50 XLM emergency reserve on IntentReactor (admin only).
#
# Required env:
#   REACTOR_ID          deployed IntentReactor contract ID (C...)
#   ADMIN_SECRET        admin account secret key
#   BENEFICIARY_ADDRESS only this address can redeem the reserve
#
# Optional env:
#   XLM_SAC             defaults to testnet XLM SAC
#   SOROBAN_RPC_URL     defaults to testnet RPC
#   STELLAR_NETWORK_PASSPHRASE

: "${REACTOR_ID:?Set REACTOR_ID}"
: "${ADMIN_SECRET:?Set ADMIN_SECRET}"
: "${ADMIN_ADDRESS:?Set ADMIN_ADDRESS}"
: "${BENEFICIARY_ADDRESS:?Set BENEFICIARY_ADDRESS}"

XLM_SAC="${XLM_SAC:-CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC}"
RPC="${SOROBAN_RPC_URL:-https://soroban-testnet.stellar.org}"
PASSPHRASE="${STELLAR_NETWORK_PASSPHRASE:-Test SDF Network ; September 2015}"

stellar contract invoke \
  --id "$REACTOR_ID" \
  --source "$ADMIN_SECRET" \
  --rpc-url "$RPC" \
  --network-passphrase "$PASSPHRASE" \
  -- configure_emergency_reserve \
  --admin "$ADMIN_ADDRESS" \
  --beneficiary "$BENEFICIARY_ADDRESS" \
  --token "$XLM_SAC"

echo "Emergency reserve configured."
echo "  Beneficiary: $BENEFICIARY_ADDRESS"
echo "  Token:       $XLM_SAC"
echo "  Amount:      50 XLM (500000000 stroops)"
echo ""
echo "Next: fund the reactor with 50 XLM, then run scripts/redeem-emergency.sh if needed."
