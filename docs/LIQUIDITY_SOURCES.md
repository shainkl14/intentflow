# Liquidity Sources Inventory

Last updated: 2026-06-30

## Horizon (SDEX)

| Network | Endpoint | Use |
|---------|----------|-----|
| Testnet | `https://horizon-testnet.stellar.org` | Order books, path find, strict send/receive |
| Mainnet | `https://horizon.stellar.org` | Production SDEX |

### SDEX APIs used

- `GET /order_book?selling_asset_type=...&buying_asset_type=...` — depth snapshot
- `GET /paths/strict-receive?destination_amount=...` — path payment simulation
- `GET /paths/strict-send?source_amount=...` — path payment simulation
- `GET /liquidity_pools` — protocol-level AMM pools (CAP-38)

### Priority pairs (testnet)

| Base | Quote | Notes |
|------|-------|-------|
| XLM (native) | USDC | Highest volume corridor |
| XLM | EURC | Secondary |
| USDC | EURC | Stable corridor |

Classic USDC testnet issuer (Circle faucet): `GA5ZSEJYB37JRC5AVABIQKCNSV6TR2NBHRY4VW4HOXK4NDT5MYQU64FF`

## Soroban tokens (SAC)

### Testnet

| Symbol | Contract ID (SAC) |
|--------|-------------------|
| XLM | `CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC` |
| USDC | `CBBHRKEP5M3NUDRISGLJKGHDHX3DA2CN2AZBQY6WLVUJ7VNLGSKBDUCM` |

Source: [Soroswap testnet docs](https://docs.soroswap.finance/readme/getting-started/quickstart)

### Mainnet

Contract addresses maintained in [soroswap/core testnet.contracts.json / mainnet.contracts.json](https://github.com/soroswap/core/tree/main/public).

## Soroban DEX protocols

### Soroswap

| Network | Component | Address / URL |
|---------|-----------|---------------|
| Mainnet | Router | `CAG5LRYQ5JVEUI5TEID72EYOVX44TTUJT5BQR2J6J77FH65PCCFAJDDH` |
| Mainnet | Factory | `CA4HEQTL2WPEUYKYKCDOHCDNIV4QHNJ7EL4J4NQ6VADP7SYHVRYZ7AW2` |
| Testnet | Contracts | `https://raw.githubusercontent.com/soroswap/core/main/public/testnet.contracts.json` |
| API | Quote | `POST https://api.soroswap.finance/quote?network={testnet\|mainnet}` |
| API | Build tx | `POST https://api.soroswap.finance/quote/build?network=...` |

Protocols param: `['soroswap', 'phoenix', 'aqua']`

Requires `Authorization: Bearer sk_...` API key.

### Phoenix

| Network | Factory (testnet) | Source |
|---------|-------------------|--------|
| Testnet | `CB4SVAWJA6TSRNOJZ7W2AWFW46D5VR4ZMFZKDIKXEINZCZEGZCJZCKMI` | soroswap/zephyr-programs |

Indexed via Soroswap aggregator API and zephyr programs.

### Aquarius

| Network | Status | Notes |
|---------|--------|-------|
| Mainnet | Live (July 2024+) | Volatile + stableswap pools |
| Testnet | Available | Multi-asset pools (2–4 tokens) |

Contract addresses: [docs.aqua.network](https://docs.aqua.network) / soroswap public JSON files.

## Soroban RPC

| Network | URL |
|---------|-----|
| Testnet | `https://soroban-testnet.stellar.org` |
| Mainnet | Provider-specific (see Stellar RPC providers) |

## Integration strategy

1. **SDEX** — direct Horizon path find (no API key)
2. **Soroban AMMs** — local xy=k pools from indexer + optional Soroswap API fallback
3. **Hybrid** — reference solver inventory module (Phase 3)

## External references

- [Soroswap deployed addresses](https://docs.soroswap.finance/smart-contracts/01-protocol-overview/03-technical-reference/deployed-addresses)
- [Soroswap aggregator concepts](https://docs.soroswap.finance/additional-resources/01-concepts/aggregator)
- [Aquarius AMM docs](https://docs.aqua.network/amm-and-pools/what-are-aquarius-amms)
