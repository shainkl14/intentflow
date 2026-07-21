import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { getAmountOut, findBestPath } from "./index.js";
import type { LiquidityGraph } from "@stellar-intent/shared";

describe("getAmountOut", () => {
  it("returns positive output for valid reserves", () => {
    const out = getAmountOut(1_000_000_000n, 100_000_000_000n, 20_000_000_000n, 30);
    assert.ok(out > 0n);
  });

  it("returns zero for zero input", () => {
    assert.equal(getAmountOut(0n, 100n, 100n, 30), 0n);
  });
});

describe("findBestPath", () => {
  const graph: LiquidityGraph = {
    assets: new Set(["contract:A", "contract:B"]),
    edges: [
      {
        id: "pool:ab",
        venue: "soroswap",
        execution_env: "soroban",
        token_a: "contract:A",
        token_b: "contract:B",
        reserve_a: 100_000_000_000_000n,
        reserve_b: 20_000_000_000_000n,
        fee_bps: 30,
      },
    ],
    updated_at: Date.now(),
  };

  it("finds direct soroban route", () => {
    const plan = findBestPath(graph, "contract:A", "contract:B", 1_000_000_000n, "soroban");
    assert.ok(plan);
    assert.equal(plan.execution_env, "soroban");
    assert.ok(BigInt(plan.estimated_amount_out) > 0n);
  });

  it("returns null for empty graph", () => {
    const empty: LiquidityGraph = {
      assets: new Set(["contract:A", "contract:B"]),
      edges: [],
      updated_at: Date.now(),
    };
    assert.equal(
      findBestPath(empty, "contract:A", "contract:B", 1_000_000_000n, "soroban"),
      null,
    );
  });

  it("finds two-hop path via intermediate", () => {
    const multi: LiquidityGraph = {
      assets: new Set(["contract:A", "contract:M", "contract:B"]),
      edges: [
        {
          id: "pool:am",
          venue: "soroswap",
          execution_env: "soroban",
          token_a: "contract:A",
          token_b: "contract:M",
          reserve_a: 100_000_000_000_000n,
          reserve_b: 50_000_000_000_000n,
          fee_bps: 30,
        },
        {
          id: "pool:mb",
          venue: "soroswap",
          execution_env: "soroban",
          token_a: "contract:M",
          token_b: "contract:B",
          reserve_a: 50_000_000_000_000n,
          reserve_b: 20_000_000_000_000n,
          fee_bps: 30,
        },
      ],
      updated_at: Date.now(),
    };
    const plan = findBestPath(multi, "contract:A", "contract:B", 1_000_000_000n, "soroban");
    assert.ok(plan);
    assert.equal(plan.hops.length, 2);
  });
});
