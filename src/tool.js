import { tool } from "ai";
import { z } from "zod";
import { buildFocusBriefing } from "./brief.js";
import { fetchPaidBrief, fetchSample } from "./client.js";

export const marketBriefInputSchema = z.object({
  mode: z
    .enum(["paid", "sample"])
    .default("paid")
    .describe("Use paid for the $0.01 x402 market brief, or sample for the free sample."),
  focus: z
    .enum(["overview", "risk", "events"])
    .default("overview")
    .describe("The summary angle the agent wants back."),
});

export async function executeMarketBrief(
  input,
  { runPaidBrief = fetchPaidBrief, runSample = fetchSample } = {},
) {
  const { mode = "paid", focus = "overview" } = input ?? {};
  if (mode === "sample") {
    const sample = await runSample();
    return {
      mode,
      focus,
      paid: false,
      sample,
      briefing: {
        focus,
        headline: sample.title ?? "Free sample received.",
        bullets: [
          `Transactions: ${sample.transactions?.value ?? "n/a"}`,
          `Active addresses: ${sample.activeAddresses?.value ?? "n/a"}`,
          `Fees: ${sample.fees?.value ?? "n/a"} ${sample.fees?.unit ?? ""}`.trim(),
        ],
        watchItems: [],
      },
    };
  }
  const result = await runPaidBrief();
  return {
    mode,
    focus,
    paid: true,
    priceUsd: result.quote.priceUsd,
    summary: result.summary,
    briefing: buildFocusBriefing(result.summary, focus),
    receipt: result.receipt,
  };
}

export function createMarketBriefTool(deps = {}) {
  return tool({
    description:
      "Buy the Blockchain IQ market brief through x402 on Base and return a structured market brief with sections, key metrics, takeaways, and the settlement receipt. The paid mode costs $0.01 USDC and refuses any quote above that price, on another network, in another asset, or to another payee.",
    inputSchema: marketBriefInputSchema,
    execute: async (input) => executeMarketBrief(input, deps),
  });
}

export const marketBriefTool = createMarketBriefTool();
