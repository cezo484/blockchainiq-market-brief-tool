# Blockchain IQ Market Brief Tool

A Vercel AI SDK tool that buys the Blockchain IQ market brief through x402 on Base and returns a structured brief an agent can use without another parsing step. The paid call costs $0.01 USDC. The tool refuses any quote above that price, on another network, in another asset, or to another payee.

Contest slot: Vercel AI SDK.

![Guarded x402 flow](demo/flow-diagram.svg)

## Problem

Agents often need a small, current market snapshot before they summarize risk or plan the next step. Raw API payloads are awkward inside an agent loop, and paid API calls need hard limits so a bad quote cannot turn into an unexpected payment.

This tool solves both sides. It reads the unpaid x402 quote first, checks it against a fixed policy, pays only the approved $0.01 Base USDC option, verifies the settlement receipt, and returns sections, metrics, and takeaways in a stable shape.

## How it works

1. The tool sends one unpaid request to `GET https://www.blockchainiq.co/api/x402/v1/brief`.
2. It expects HTTP 402 and decodes the `PAYMENT-REQUIRED` header.
3. It selects only scheme `exact`, network `eip155:8453`, Base USDC, the Blockchain IQ catalog payee, and an amount at or below `10000` atomic units.
4. Only after that check does it create the signer and x402 client.
5. The paid response must include a successful `PAYMENT-RESPONSE` receipt with a transaction hash.
6. The brief payload is validated, then converted into structured output.

## Output shape

The paid result includes:

- `headline`: the largest 24h move in one line.
- `coins`: BTC, ETH, SOL, and XRP data by market cap rank, each with a trend label.
- `metrics`: 24h breadth, average 24h/7d/30d moves, strongest and weakest coins by horizon, and trend groups.
- `sections.marketPulse`: headline, breadth, and average moves.
- `sections.leadersAndLaggards`: strongest, weakest, and largest absolute 24h moves.
- `sections.trendMix`: coins aligned up, aligned down, or mixed across 24h, 7d, and 30d.
- `sections.riskWatch`: Blockchain IQ risk flags and the high-importance event count.
- `sections.events`: high-importance scheduled events.
- `takeaways`: short factual lines for an agent summary.
- `briefing`: a focus-specific view for `overview`, `risk`, or `events`.
- `receipt`: the verified x402 settlement receipt, including the transaction hash.

## Free sample output

The free sample path uses `GET https://www.blockchainiq.co/api/x402/v1/sample`. It does not sign or pay. A saved sample response is in `demo/sample-output.json`, and the card below was generated from that file.

![Blockchain IQ free sample card](demo/sample-brief-card.svg)

```json
{
  "chain": "btc",
  "title": "Bitcoin Network",
  "asOf": "2026-11-29",
  "transactions": { "value": 608030, "unit": "count" },
  "activeAddresses": { "value": 576719, "unit": "count" },
  "fees": { "value": 2.88801366, "unit": "BTC" },
  "refreshedAt": "2026-12-01T17:00:48.650Z"
}
```

Regenerate the PNG demo images after refreshing the sample:

```bash
node src/cli.js sample > demo/sample-output.json
python3 demo/generate_demo.py
```

## Requirements

- Node.js 20 or newer
- For the paid call: a dedicated Base wallet holding at least 0.01 USDC
- For the optional model demo: an OpenAI API key
- For demo image regeneration: Python 3 with matplotlib

No Blockchain IQ account or API key is needed.

## Setup

```bash
npm install
```

Run the tests. They use mocked HTTP responses and mocked payment fetches, so they do not spend funds.

```bash
npm test
```

Read the free sample:

```bash
npm run sample
```

Read the unpaid price quote. This sends one unpaid request, expects HTTP 402, and prints the selected payment option. It does not sign or pay.

```bash
npm run quote
```

Expected quote: scheme `exact`, network `eip155:8453`, asset Base USDC, amount `10000` atomic units, price $0.01.

## Paid call

Create a local `.env` file from the example and set a dedicated wallet key. The `.env` file is ignored by git. Never commit a private key.

```bash
cp .env.example .env
# edit .env and set AGENT_PRIVATE_KEY
npm run paid-brief
```

The command checks the unpaid quote, creates an x402 client with a $0.01 per-payment cap and the same policy filter, makes the paid call, validates the brief shape, decodes the `PAYMENT-RESPONSE` receipt, prints the structured result, and writes the full result to `receipts/latest-paid-call.json`.

The API charge is exactly 0.01 USDC for the brief. In the x402 exact flow the payer signs a USDC authorization and the facilitator settles it, so the wallet needs USDC on Base for the call itself.

## Proof

First real paid run completed on 2026-12-09.

- Transaction hash: `0xc3039253630e2a5ebb020d8ba483e7ae450bab73a88310e22c9bb6c60af99e11`
- Network: Base (`eip155:8453`)
- Price: $0.01 USDC
- Payer: `0xC7a3f67d7Af9339555d9bbFf3125fB87F1683c5F`

## Use as a Vercel AI SDK tool

```js
import { generateText, isStepCount } from "ai";
import { openai } from "@ai-sdk/openai";
import { marketBriefTool } from "./src/tool.js";

const result = await generateText({
  model: openai(process.env.AI_MODEL || "gpt-4o-mini"),
  tools: { marketBrief: marketBriefTool },
  stopWhen: isStepCount(3),
  prompt: "Use the market brief tool once, then give a short risk summary.",
});

console.log(result.text);
```

A ready model demo is included. It needs `OPENAI_API_KEY` and can spend $0.01 USDC if the model calls the paid tool.

```bash
npm run agent -- "Use the market brief tool once, then summarize the risk flags."
```

## Safety controls

- The unpaid quote is checked before any signer is created.
- The x402 client has a $0.01 spend cap.
- A policy filter accepts only scheme `exact`, network `eip155:8453`, Base USDC, the Blockchain IQ payee from the catalog, and an amount at or below 10000 atomic units.
- The private key is read from the environment only. It is never printed.
- A paid response without a successful `PAYMENT-RESPONSE` receipt is treated as an error.
- Brief and sample payloads are validated before use. Malformed data fails loudly instead of producing a summary.

## Project layout

- `src/constants.js`: API URLs, Base network, USDC asset, payee and price cap.
- `src/brief.js`: payment header decoding, payment option selection, structured brief output, focus briefings, and sample summaries.
- `src/client.js`: free sample, unpaid quote and paid brief calls.
- `src/tool.js`: Vercel AI SDK tool definition.
- `src/cli.js`: `sample`, `quote` and `paid-brief` commands.
- `src/agent.js`: optional model demo.
- `demo/`: free sample output, SVG sample card and flow diagram, and the PNG demo image generator.
- `test/`: Node test runner tests with mocked HTTP and payment fetches.

## License

MIT. See `LICENSE`.
