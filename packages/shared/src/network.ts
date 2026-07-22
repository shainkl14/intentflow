import { Networks } from "@stellar/stellar-sdk";
import type { StellarNetwork } from "./types.js";

export interface NetworkConfig {
  network: StellarNetwork;
  horizonUrl: string;
  rpcUrl: string;
  passphrase: string;
  chainId: "stellar:testnet" | "stellar:mainnet";
}

const CONFIGS: Record<StellarNetwork, NetworkConfig> = {
  testnet: {
    network: "testnet",
    horizonUrl: "https://horizon-testnet.stellar.org",
    rpcUrl: "https://soroban-testnet.stellar.org",
    passphrase: Networks.TESTNET,
    chainId: "stellar:testnet",
  },
  mainnet: {
    network: "mainnet",
    horizonUrl: "https://horizon.stellar.org",
    rpcUrl: process.env.SOROBAN_RPC_URL ?? "https://soroban-mainnet.stellar.org",
    passphrase: Networks.PUBLIC,
    chainId: "stellar:mainnet",
  },
};

export function getNetworkConfig(
  network: StellarNetwork = (process.env.STELLAR_NETWORK as StellarNetwork) ?? "testnet",
): NetworkConfig {
  return CONFIGS[network] ?? CONFIGS.testnet;
}
