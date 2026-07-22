"use client";

import { useEffect, useState } from "react";
import {
  allowAllModules,
  FREIGHTER_ID,
  StellarWalletsKit,
  WalletNetwork,
} from "@creit.tech/stellar-wallets-kit";
import { useSettings } from "./settings";
import { getNetworkEndpoints } from "./constants";

let kit: StellarWalletsKit | null = null;

function walletNetwork(network: "testnet" | "mainnet"): WalletNetwork {
  return network === "mainnet" ? WalletNetwork.PUBLIC : WalletNetwork.TESTNET;
}

function getKit(network: "testnet" | "mainnet") {
  if (!kit) {
    kit = new StellarWalletsKit({
      network: walletNetwork(network),
      selectedWalletId: FREIGHTER_ID,
      modules: allowAllModules(),
    });
  }
  return kit;
}

export function useWallet() {
  const { settings } = useSettings();
  const [address, setAddress] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);
  const endpoints = getNetworkEndpoints(settings.network);

  useEffect(() => {
    getKit(settings.network)
      .getAddress()
      .then(({ address: a }) => setAddress(a))
      .catch(() => setAddress(null));
  }, [settings.network]);

  const connect = async () => {
    setConnecting(true);
    try {
      await getKit(settings.network).openModal({
        onWalletSelected: async (option) => {
          getKit(settings.network).setWallet(option.id);
          const { address: a } = await getKit(settings.network).getAddress();
          setAddress(a);
        },
      });
    } finally {
      setConnecting(false);
    }
  };

  const disconnect = async () => {
    try {
      await getKit(settings.network).disconnect();
    } catch {
      /* some modules have no disconnect; clear locally */
    }
    setAddress(null);
  };

  const signTransaction = async (xdr: string) => {
    const { signedTxXdr } = await getKit(settings.network).signTransaction(xdr, {
      networkPassphrase: endpoints.passphrase,
    });
    return signedTxXdr;
  };

  /**
   * SEP-53 / SEP-43 message signature for an intent hash.
   * Returns 64-byte ed25519 signature as lowercase hex.
   */
  const signMessage = async (message: string): Promise<string> => {
    const { signedMessage } = await getKit(settings.network).signMessage(message, {
      networkPassphrase: endpoints.passphrase,
      address: address ?? undefined,
    });
    if (!signedMessage) {
      throw new Error("Wallet returned an empty signature");
    }
    if (/^[0-9a-fA-F]{128}$/.test(signedMessage)) {
      return signedMessage.toLowerCase();
    }
    const binary =
      typeof atob === "function"
        ? Uint8Array.from(atob(signedMessage), (c) => c.charCodeAt(0))
        : Uint8Array.from(Buffer.from(signedMessage, "base64"));
    if (binary.length !== 64) {
      throw new Error(`Expected 64-byte signature, got ${binary.length}`);
    }
    return Array.from(binary, (b) => b.toString(16).padStart(2, "0")).join("");
  };

  return {
    address,
    connect,
    connecting,
    disconnect,
    signTransaction,
    signMessage,
    network: settings.network,
    endpoints,
  };
}
