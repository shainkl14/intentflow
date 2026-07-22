import { Networks } from "@stellar/stellar-sdk";
import type { Network } from "./settings";

export interface NetworkEndpoints {
  rpcUrl: string;
  horizonUrl: string;
  passphrase: string;
  explorerBase: string;
  label: string;
}

const NETWORKS: Record<Network, NetworkEndpoints> = {
  testnet: {
    rpcUrl: "https://soroban-testnet.stellar.org",
    horizonUrl: "https://horizon-testnet.stellar.org",
    passphrase: Networks.TESTNET,
    explorerBase: "https://stellar.expert/explorer/testnet",
    label: "testnet",
  },
  mainnet: {
    rpcUrl: "https://soroban-mainnet.stellar.org",
    horizonUrl: "https://horizon.stellar.org",
    passphrase: Networks.PUBLIC,
    explorerBase: "https://stellar.expert/explorer/public",
    label: "mainnet",
  },
};

/** @deprecated Prefer getNetworkEndpoints(settings.network) */
export const NETWORK = NETWORKS.testnet;

export function getNetworkEndpoints(network: Network = "testnet"): NetworkEndpoints {
  return NETWORKS[network] ?? NETWORKS.testnet;
}

export const INTENT_API_URL =
  process.env.NEXT_PUBLIC_INTENT_API_URL ?? "http://localhost:8787";

export const BASE_FEE = "100000";
export const TX_TIMEOUT_SEC = 30;
