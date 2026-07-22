import { getNetworkConfig } from "@stellar-intent/shared";

export interface ConfirmResult {
  ok: boolean;
  status?: string;
  error?: string;
}

/**
 * Poll Soroban RPC getTransaction until SUCCESS / FAILED or timeout.
 */
export async function confirmTransaction(
  txHash: string,
  opts: { rpcUrl?: string; timeoutMs?: number; pollMs?: number } = {},
): Promise<ConfirmResult> {
  const rpcUrl =
    opts.rpcUrl ??
    process.env.SOROBAN_RPC_URL ??
    getNetworkConfig().rpcUrl;
  const timeoutMs = opts.timeoutMs ?? 60_000;
  const pollMs = opts.pollMs ?? 2_000;
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    try {
      const res = await fetch(rpcUrl, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "getTransaction",
          params: { hash: txHash },
        }),
      });
      const body = (await res.json()) as {
        result?: { status?: string };
        error?: { message?: string };
      };
      const status = body.result?.status;
      if (status === "SUCCESS") return { ok: true, status };
      if (status === "FAILED") {
        return { ok: false, status, error: "Transaction FAILED on ledger" };
      }
      // NOT_FOUND / PENDING — keep polling
    } catch (e) {
      return { ok: false, error: String(e) };
    }
    await new Promise((r) => setTimeout(r, pollMs));
  }
  return { ok: false, error: "Timeout waiting for transaction confirmation" };
}
