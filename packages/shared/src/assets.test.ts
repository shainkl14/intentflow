import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  getCorridorAssets,
  getDefaultAssets,
  toClassicAsset,
  toContractAsset,
  resolveAsset,
  TESTNET_ASSETS,
} from "./assets.js";

describe("asset dual-map", () => {
  it("testnet corridor has classic + contract twins", () => {
    const c = getCorridorAssets("testnet");
    assert.equal(c.xlm.classic.type, "native");
    assert.equal(c.xlm.contract.contract_id, TESTNET_ASSETS.XLM_SAC);
    assert.equal(c.usdc.classic.type, "classic");
    assert.equal(c.usdc.contract.contract_id, TESTNET_ASSETS.USDC_SAC);
  });

  it("getDefaultAssets returns contract refs on testnet", () => {
    const { xlm, usdc } = getDefaultAssets("testnet");
    assert.equal(xlm.type, "contract");
    assert.equal(usdc.type, "contract");
  });

  it("toClassicAsset / toContractAsset round-trip symbols", () => {
    const { xlm, usdc } = getDefaultAssets("testnet");
    const xlmClassic = toClassicAsset(xlm, "testnet");
    const usdcClassic = toClassicAsset(usdc, "testnet");
    assert.equal(xlmClassic.type, "native");
    assert.equal(usdcClassic.type, "classic");
    assert.equal(toContractAsset(xlmClassic, "testnet").contract_id, TESTNET_ASSETS.XLM_SAC);
    assert.equal(toContractAsset(usdcClassic, "testnet").contract_id, TESTNET_ASSETS.USDC_SAC);
  });

  it("resolveAsset prefers contract by default", () => {
    const a = resolveAsset("USDC", "testnet");
    assert.equal(a.type, "contract");
    const b = resolveAsset("XLM", "testnet", "classic");
    assert.equal(b.type, "native");
  });
});
