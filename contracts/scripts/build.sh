#!/usr/bin/env bash
# Build and deploy IntentReactor to Stellar testnet
set -euo pipefail
cd "$(dirname "$0")/.."
stellar contract build --package intent_reactor
echo "WASM built at target/wasm32-unknown-unknown/release/intent_reactor.wasm"
echo "Deploy: stellar contract deploy --wasm target/wasm32-unknown-unknown/release/intent_reactor.wasm --source-account YOUR_KEY"
