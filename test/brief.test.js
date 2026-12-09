import assert from "node:assert/strict";
import test from "node:test";
import {
  buildFocusBriefing,
  decodePaymentResponseHeader,
  selectBriefPaymentRequirement,
  summarizeBrief,
  summarizeSample,
} from "../src/brief.js";
import { BASE_NETWORK, BASE_USDC, BIQ_PAY_TO } from "../src/constants.js";
import { parseDotEnv, requirePrivateKey } from "../src/env.js";

function requirement(overrides = {}) {
  return {
    scheme: "exact",
    network: BASE_NETWORK,
    asset: BASE_USDC,
    amount: "10000",
    payTo: BIQ_PAY_TO,
    maxTimeoutSeconds: 60,
    extra: {},
    ...overrides,
  };
}

test("selects only the capped Base USDC brief payment option", () => {
  const selected = selectBriefPaymentRequirement({
    x402Version: 2,
    accepts: [
      requirement({ network: "eip155:137" }),
      requirement({ amount: "10001" }),
      requirement(),
    ],
  });
  assert.equal(selected.amount, "10000");
  assert.equal(selected.payTo, BIQ_PAY_TO);
});

test("rejects a wrong payee or an over-cap quote", () => {
  assert.throws(
    () =>
      selectBriefPaymentRequirement({
        accepts: [requirement({ payTo: "0x0000000000000000000000000000000000000001" })],
      }),
    /No acceptable/,
  );
  assert.throws(
    () => selectBriefPaymentRequirement({ accepts: [requirement({ amount: "20000" })] }),
    /No acceptable/,
  );
});

test("decodes a successful payment response header", () => {
  const header = Buffer.from(
    JSON.stringify({
      success: true,
      transaction: "0xabc123",
      network: BASE_NETWORK,
      payer: "0x1111111111111111111111111111111111111111",
      amount: "10000",
    }),
  ).toString("base64");
  assert.deepEqual(decodePaymentResponseHeader(header), {
    success: true,
    transaction: "0xabc123",
    network: BASE_NETWORK,
    payer: "0x1111111111111111111111111111111111111111",
    amount: "10000",
  });
});

test("summarizes a brief by rank and largest 24h move", () => {
  const summary = summarizeBrief({
    eventCount: 2,
    flagCount: 1,
    data: {
      asOf: "2026-12-01T00:00:00.000Z",
      coins: [
        { symbol: "eth", price: 3000, change24h: -2.5, change7d: 1, change30d: 4, marketCapRank: 2 },
        { symbol: "btc", price: 90000, change24h: 0.5, change7d: -1, change30d: -3, marketCapRank: 1 },
      ],
      events: [
        { date: "2026-12-02", time: "08:30", title: "Jobs report", category: "Macro", importance: 3 },
        { date: "2026-12-02", time: null, title: "Minor event", category: "Crypto", importance: 1 },
      ],
      flags: ["One high-importance event in the next 48h."],
    },
  });
  assert.equal(summary.coins[0].symbol, "BTC");
  assert.deepEqual(summary.biggest24hMove, { symbol: "ETH", change24h: -2.5 });
  assert.equal(summary.highImportanceEvents.length, 1);
  assert.equal(summary.flags.length, 1);
  assert.equal(summary.metrics.advancers24h, 1);
  assert.equal(summary.metrics.decliners24h, 1);
  assert.equal(summary.metrics.averageChange24h, -1);
  assert.deepEqual(summary.sections.leadersAndLaggards.strongest24h, {
    symbol: "BTC",
    change24h: 0.5,
  });
  assert.match(summary.headline, /ETH/);
  assert.ok(summary.takeaways.some((line) => line.includes("24h range")));
});

test("builds focus briefings for risk and events", () => {
  const summary = summarizeBrief({
    data: {
      asOf: "2026-12-01T00:00:00.000Z",
      coins: [
        { symbol: "btc", price: 90000, change24h: 1, change7d: 2, change30d: 3, marketCapRank: 1 },
      ],
      events: [
        { date: "2026-12-02", time: "08:30", title: "Jobs report", category: "Macro", importance: 3 },
      ],
      flags: ["Event risk is elevated."],
    },
  });
  const risk = buildFocusBriefing(summary, "risk");
  assert.equal(risk.focus, "risk");
  assert.ok(risk.watchItems.includes("Event risk is elevated."));
  const events = buildFocusBriefing(summary, "events");
  assert.ok(events.bullets.some((line) => line.includes("Jobs report")));
});

test("summarizes the free sample and rejects malformed briefs", () => {
  const sample = summarizeSample({
    data: {
      chain: "btc",
      title: "Bitcoin Network",
      asOf: "2026-12-01",
      transactions: { value: 10, unit: "count", basis: "day" },
      activeAddresses: { value: 5, unit: "count", basis: "day" },
      fees: { value: 1.5, unit: "BTC", basis: "day" },
      refreshedAt: "2026-12-01T00:00:00.000Z",
    },
  });
  assert.equal(sample.transactions.value, 10);
  assert.throws(() => summarizeBrief({ data: { coins: [] } }), /no coins/);
});

test("parses env files and validates private key shape", () => {
  assert.deepEqual(parseDotEnv("A=1\n# note\nB='two'\n"), { A: "1", B: "two" });
  assert.equal(
    requirePrivateKey({ AGENT_PRIVATE_KEY: `0x${"a".repeat(64)}` }),
    `0x${"a".repeat(64)}`,
  );
  assert.throws(() => requirePrivateKey({ AGENT_PRIVATE_KEY: "nope" }), /32-byte/);
});
