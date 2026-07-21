import { Asset } from "@stellar/stellar-sdk";
import type { AssetRef, StellarNetwork } from "./types.js";

/** Testnet SAC + classic assets — see docs/LIQUIDITY_SOURCES.md */
export const TESTNET_ASSETS = {
  XLM_SAC: "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC",
  USDC_SAC: "CBBHRKEP5M3NUDRISGLJKGHDHX3DA2CN2AZBQY6WLVUJ7VNLGSKBDUCM",
  USDC_ISSUER: "GA5ZSEJYB37JRC5AVABIQKCNSV6TR2NBHRY4VW4HOXK4NDT5MYQU64FF",
} as const;

export const MAINNET_ASSETS = {
  USDC_ISSUER: "GA5ZSEJYB37JRC5AVABIQKCNSV6TR2NBHRY4VW4HOXK4NDT5MYQU64FF",
} as const;

/** Dual representation so SDEX (classic) and Soroban (SAC) share a corridor. */
export interface CorridorAsset {
  symbol: "XLM" | "USDC";
  /** Preferred for Soroban / reactor settlement */
  contract: AssetRef;
  /** Preferred for Horizon SDEX / path payments */
  classic: AssetRef;
}

export function nativeAsset(): AssetRef {
  return { type: "native", id: "native:XLM" };
}

export function classicAsset(code: string, issuer: string): AssetRef {
  return {
    type: "classic",
    code,
    issuer,
    id: `classic:${code}:${issuer}`,
  };
}

export function contractAsset(contractId: string, symbol = "TOKEN"): AssetRef {
  return {
    type: "contract",
    contract_id: contractId,
    code: symbol,
    id: `contract:${contractId}`,
  };
}

export function getCorridorAssets(network: StellarNetwork): {
  xlm: CorridorAsset;
  usdc: CorridorAsset;
} {
  if (network === "mainnet") {
    const xlmClassic = nativeAsset();
    // Mainnet XLM SAC is the native SAC wrapping; use native for both until configured.
    return {
      xlm: {
        symbol: "XLM",
        classic: xlmClassic,
        contract: xlmClassic,
      },
      usdc: {
        symbol: "USDC",
        classic: classicAsset("USDC", MAINNET_ASSETS.USDC_ISSUER),
        contract: classicAsset("USDC", MAINNET_ASSETS.USDC_ISSUER),
      },
    };
  }
  return {
    xlm: {
      symbol: "XLM",
      classic: nativeAsset(),
      contract: contractAsset(TESTNET_ASSETS.XLM_SAC, "XLM"),
    },
    usdc: {
      symbol: "USDC",
      classic: classicAsset("USDC", TESTNET_ASSETS.USDC_ISSUER),
      contract: contractAsset(TESTNET_ASSETS.USDC_SAC, "USDC"),
    },
  };
}

/**
 * Default assets for intents / Soroban settlement (SAC on testnet).
 * Use getCorridorAssets().*.classic for Horizon SDEX.
 */
export function getDefaultAssets(network: StellarNetwork): {
  xlm: AssetRef;
  usdc: AssetRef;
} {
  const c = getCorridorAssets(network);
  return {
    xlm: c.xlm.contract,
    usdc: c.usdc.contract,
  };
}

/** Resolve symbol → contract AssetRef (Soroban path). */
export function resolveAsset(
  symbol: string,
  network: StellarNetwork,
  prefer: "contract" | "classic" = "contract",
): AssetRef {
  const c = getCorridorAssets(network);
  const key = symbol.toUpperCase() === "USDC" ? "usdc" : "xlm";
  return prefer === "classic" ? c[key].classic : c[key].contract;
}

/** Map any corridor ref to its classic twin for Horizon. */
export function toClassicAsset(asset: AssetRef, network: StellarNetwork): AssetRef {
  const c = getCorridorAssets(network);
  if (asset.type === "native" || asset.id === "native:XLM") return c.xlm.classic;
  if (asset.code === "XLM" || asset.contract_id === TESTNET_ASSETS.XLM_SAC) {
    return c.xlm.classic;
  }
  if (
    asset.code === "USDC" ||
    asset.contract_id === TESTNET_ASSETS.USDC_SAC ||
    asset.id.includes(TESTNET_ASSETS.USDC_ISSUER)
  ) {
    return c.usdc.classic;
  }
  if (asset.type === "classic") return asset;
  throw new Error(`No classic twin for ${asset.id}`);
}

/** Map any corridor ref to its SAC/contract twin for Soroban. */
export function toContractAsset(asset: AssetRef, network: StellarNetwork): AssetRef {
  const c = getCorridorAssets(network);
  if (asset.code === "XLM" || asset.type === "native" || asset.id === "native:XLM") {
    return c.xlm.contract;
  }
  if (asset.code === "USDC" || asset.id.includes("USDC")) {
    return c.usdc.contract;
  }
  if (asset.type === "contract") return asset;
  throw new Error(`No contract twin for ${asset.id}`);
}

export function assetToHorizonParams(asset: AssetRef): Record<string, string> {
  if (asset.type === "native") {
    return { asset_type: "native" };
  }
  if (asset.type === "classic" && asset.code && asset.issuer) {
    return {
      asset_type: "credit_alphanum4",
      asset_code: asset.code,
      asset_issuer: asset.issuer,
    };
  }
  throw new Error(`Asset ${asset.id} is not a classic/native Horizon asset`);
}

export function assetToStellarSdk(asset: AssetRef): Asset {
  if (asset.type === "native") return Asset.native();
  if (asset.type === "classic" && asset.code && asset.issuer) {
    return new Asset(asset.code, asset.issuer);
  }
  throw new Error(`Cannot convert contract asset to classic Asset: ${asset.id}`);
}

export function stroopsToDecimal(stroops: bigint, decimals = 7): string {
  const divisor = 10n ** BigInt(decimals);
  const whole = stroops / divisor;
  const frac = stroops % divisor;
  const fracStr = frac.toString().padStart(decimals, "0").replace(/0+$/, "");
  return fracStr ? `${whole}.${fracStr}` : whole.toString();
}

export function decimalToStroops(amount: string, decimals = 7): bigint {
  const [whole, frac = ""] = amount.split(".");
  const padded = (frac + "0".repeat(decimals)).slice(0, decimals);
  return BigInt(whole) * 10n ** BigInt(decimals) + BigInt(padded || "0");
}
