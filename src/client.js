import {
  BASE_NETWORK,
  BASE_USDC,
  BIQ_PAY_TO,
  BRIEF_URL,
  MAX_BRIEF_PRICE_ATOMIC,
  MAX_BRIEF_PRICE_USD,
  SAMPLE_URL,
} from "./constants.js";
import {
  decodeBase64Json,
  decodePaymentResponseHeader,
  selectBriefPaymentRequirement,
  summarizeBrief,
  summarizeSample,
} from "./brief.js";
import { requirePrivateKey } from "./env.js";

async function readJson(response, label) {
  const text = await response.text();
  let body = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = null;
  }
  if (!response.ok) {
    const detail = text ? text.slice(0, 240) : "empty body";
    throw new Error(`${label} failed with HTTP ${response.status}: ${detail}`);
  }
  if (body === null) throw new Error(`${label} returned a non-JSON body.`);
  return body;
}

export async function fetchSample({ fetchImpl = fetch } = {}) {
  const response = await fetchImpl(SAMPLE_URL, { headers: { accept: "application/json" } });
  const payload = await readJson(response, "Free sample request");
  return summarizeSample(payload);
}

export async function fetchBriefQuote({ fetchImpl = fetch } = {}) {
  const response = await fetchImpl(BRIEF_URL, { headers: { accept: "application/json" } });
  if (response.status !== 402) {
    const text = await response.text().catch(() => "");
    throw new Error(
      `Expected HTTP 402 from the unpaid brief request, got HTTP ${response.status}: ${text.slice(0, 240)}`,
    );
  }
  const paymentRequired = decodeBase64Json(
    response.headers.get("payment-required"),
    "PAYMENT-REQUIRED",
  );
  const requirement = selectBriefPaymentRequirement(paymentRequired);
  return {
    resource: BRIEF_URL,
    x402Version: paymentRequired.x402Version ?? null,
    scheme: requirement.scheme,
    network: requirement.network,
    asset: requirement.asset,
    amountAtomic: String(requirement.amount),
    priceUsd: Number(requirement.amount) / 1_000_000,
    payTo: requirement.payTo,
  };
}

export async function createPaidFetch(privateKey) {
  const [{ wrapFetchWithPayment, x402Client }, { ExactEvmScheme }, { privateKeyToAccount }] =
    await Promise.all([
      import("@x402/fetch"),
      import("@x402/evm/exact/client"),
      import("viem/accounts"),
    ]);

  const account = privateKeyToAccount(privateKey);
  const client = x402Client.fromConfig({
    schemes: [{ network: BASE_NETWORK, client: new ExactEvmScheme(account) }],
    spendControls: { maxAmountPerPayment: MAX_BRIEF_PRICE_USD },
    policies: [
      (_version, requirements) =>
        requirements.filter((req) => {
          if (req.scheme !== "exact") return false;
          if (req.network !== BASE_NETWORK) return false;
          if (String(req.asset).toLowerCase() !== BASE_USDC.toLowerCase()) return false;
          if (String(req.payTo).toLowerCase() !== BIQ_PAY_TO.toLowerCase()) return false;
          try {
            return BigInt(req.amount) <= MAX_BRIEF_PRICE_ATOMIC;
          } catch {
            return false;
          }
        }),
    ],
  });
  return wrapFetchWithPayment(fetch, client);
}

export async function fetchPaidBrief({
  fetchImpl = fetch,
  createPaidFetchImpl = createPaidFetch,
  env = process.env,
} = {}) {
  const quote = await fetchBriefQuote({ fetchImpl });
  const privateKey = requirePrivateKey(env);
  const paidFetch = await createPaidFetchImpl(privateKey);
  const response = await paidFetch(BRIEF_URL, { headers: { accept: "application/json" } });
  const payload = await readJson(response, "Paid brief request");
  const receiptHeader = response.headers.get("payment-response");
  if (!receiptHeader) {
    throw new Error("Paid brief response has no PAYMENT-RESPONSE receipt header.");
  }
  return {
    quote,
    summary: summarizeBrief(payload),
    receipt: decodePaymentResponseHeader(receiptHeader),
  };
}
