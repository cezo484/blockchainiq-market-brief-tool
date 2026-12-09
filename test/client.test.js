import assert from "node:assert/strict";
import test from "node:test";
import { fetchBriefQuote, fetchPaidBrief, fetchSample } from "../src/client.js";
import { BASE_NETWORK, BASE_USDC, BIQ_PAY_TO } from "../src/constants.js";

function jsonResponse(body, init = {}) {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
    ...init,
  });
}

function paymentRequiredHeader(amount = "10000") {
  return Buffer.from(
    JSON.stringify({
      x402Version: 2,
      resource: { url: "https://www.blockchainiq.co/api/x402/v1/brief" },
      accepts: [
        {
          scheme: "exact",
          network: BASE_NETWORK,
          asset: BASE_USDC,
          amount,
          payTo: BIQ_PAY_TO,
          maxTimeoutSeconds: 60,
          extra: {},
        },
      ],
    }),
  ).toString("base64");
}

function briefPayload() {
  return {
    eventCount: 0,
    flagCount: 0,
    data: {
      asOf: "2026-12-01T00:00:00.000Z",
      coins: [
        { symbol: "btc", price: 90000, change24h: 1, change7d: 2, change30d: 3, marketCapRank: 1 },
      ],
      events: [],
      flags: [],
    },
  };
}

test("fetches and summarizes the free sample", async () => {
  const result = await fetchSample({
    fetchImpl: async () =>
      jsonResponse({
        data: {
          chain: "btc",
          title: "Bitcoin Network",
          asOf: "2026-12-01",
          transactions: { value: 10, unit: "count", basis: "day" },
          activeAddresses: { value: 5, unit: "count", basis: "day" },
          fees: { value: 1, unit: "BTC", basis: "day" },
        },
      }),
  });
  assert.equal(result.chain, "btc");
});

test("reads the unpaid 402 quote without a key", async () => {
  const quote = await fetchBriefQuote({
    fetchImpl: async () =>
      new Response("payment required", {
        status: 402,
        headers: { "payment-required": paymentRequiredHeader() },
      }),
  });
  assert.equal(quote.amountAtomic, "10000");
  assert.equal(quote.priceUsd, 0.01);
});

test("paid brief returns summary and receipt with mocked payment fetch", async () => {
  const receipt = Buffer.from(
    JSON.stringify({
      success: true,
      transaction: "0xfeed",
      network: BASE_NETWORK,
      payer: "0x2222222222222222222222222222222222222222",
      amount: "10000",
    }),
  ).toString("base64");
  const result = await fetchPaidBrief({
    env: { AGENT_PRIVATE_KEY: `0x${"b".repeat(64)}` },
    fetchImpl: async () =>
      new Response("payment required", {
        status: 402,
        headers: { "payment-required": paymentRequiredHeader() },
      }),
    createPaidFetchImpl: async () => async () =>
      jsonResponse(briefPayload(), { headers: { "payment-response": receipt } }),
  });
  assert.equal(result.summary.coins[0].symbol, "BTC");
  assert.equal(result.receipt.transaction, "0xfeed");
});

test("over-cap quote stops before creating a paid fetch", async () => {
  let paidFetchCreated = false;
  await assert.rejects(
    fetchPaidBrief({
      env: { AGENT_PRIVATE_KEY: `0x${"c".repeat(64)}` },
      fetchImpl: async () =>
        new Response("payment required", {
          status: 402,
          headers: { "payment-required": paymentRequiredHeader("20000") },
        }),
      createPaidFetchImpl: async () => {
        paidFetchCreated = true;
        return async () => jsonResponse(briefPayload());
      },
    }),
    /No acceptable/,
  );
  assert.equal(paidFetchCreated, false);
});
