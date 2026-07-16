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

export function getDefaultAssets(network: StellarNetwork): {
  xlm: AssetRef;
  usdc: AssetRef;
} {
  if (network === "mainnet") {
    return {
      xlm: nativeAsset(),
      usdc: classicAsset("USDC", MAINNET_ASSETS.USDC_ISSUER),
    };
  }
  return {
    xlm: contractAsset(TESTNET_ASSETS.XLM_SAC, "XLM"),
    usdc: contractAsset(TESTNET_ASSETS.USDC_SAC, "USDC"),
  };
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
