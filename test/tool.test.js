import assert from "node:assert/strict";
import test from "node:test";
import { createMarketBriefTool, executeMarketBrief } from "../src/tool.js";

test("tool execute delegates to the paid brief runner", async () => {
  const result = await executeMarketBrief(
    { mode: "paid", focus: "risk" },
    {
      runPaidBrief: async () => ({
        quote: { priceUsd: 0.01 },
        summary: {
          headline: "BTC had the largest 24h move at +1.00%.",
          coins: [{ symbol: "BTC" }],
          takeaways: ["BTC had the largest 24h move at +1.00%."],
          flags: ["Event risk is elevated."],
          highImportanceEvents: [],
        },
        receipt: { transaction: "0x123", network: "eip155:8453" },
      }),
      runSample: async () => ({ chain: "btc" }),
    },
  );
  assert.equal(result.paid, true);
  assert.equal(result.receipt.transaction, "0x123");
  assert.equal(result.briefing.focus, "risk");
  assert.ok(result.briefing.watchItems.includes("Event risk is elevated."));
});

test("tool execute can run the free sample path", async () => {
  const result = await executeMarketBrief(
    { mode: "sample", focus: "overview" },
    {
      runPaidBrief: async () => {
        throw new Error("paid path should not run");
      },
      runSample: async () => ({ chain: "btc" }),
    },
  );
  assert.equal(result.paid, false);
  assert.equal(result.sample.chain, "btc");
});

test("creates a Vercel AI SDK tool with an input schema", () => {
  const tool = createMarketBriefTool();
  assert.equal(typeof tool.execute, "function");
  assert.ok(tool.inputSchema);
});
