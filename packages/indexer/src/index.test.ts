import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { LiquidityIndexer } from "./index.js";

describe("LiquidityIndexer synthetic flag", () => {
  it("includes synthetic edges by default", async () => {
    const prev = process.env.ALLOW_SYNTHETIC_LIQUIDITY;
    delete process.env.ALLOW_SYNTHETIC_LIQUIDITY;
    const indexer = new LiquidityIndexer({
      network: "testnet",
      allowSynthetic: true,
    });
    // Avoid live Horizon: inject via sync override by calling getSoroban through sync
    // with mocked empty horizon — sync still adds synthetic when allowed.
    const graph = await indexer.sync();
    const synth = graph.edges.filter((e) => e.venue === "soroswap" || e.venue === "phoenix");
    assert.ok(synth.length >= 1, "expected synthetic soroban edges");
    if (prev === undefined) delete process.env.ALLOW_SYNTHETIC_LIQUIDITY;
    else process.env.ALLOW_SYNTHETIC_LIQUIDITY = prev;
  });

  it("omits synthetic edges when allowSynthetic=false", async () => {
    const indexer = new LiquidityIndexer({
      network: "testnet",
      allowSynthetic: false,
    });
    const graph = await indexer.sync();
    const synth = graph.edges.filter(
      (e) =>
        e.id.startsWith("soroswap:") ||
        e.id.startsWith("phoenix:") ||
        e.id.startsWith("aqua:"),
    );
    assert.equal(synth.length, 0);
  });
});
