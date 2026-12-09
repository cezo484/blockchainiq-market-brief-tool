import { mkdirSync, writeFileSync } from "node:fs";
import { fetchBriefQuote, fetchPaidBrief, fetchSample } from "./client.js";
import { loadDotEnv } from "./env.js";

loadDotEnv();

function printJson(value) {
  console.log(JSON.stringify(value, null, 2));
}

async function main() {
  const command = process.argv[2] ?? "sample";
  if (command === "sample") {
    printJson(await fetchSample());
    return;
  }
  if (command === "quote") {
    printJson(await fetchBriefQuote());
    return;
  }
  if (command === "paid-brief") {
    const result = await fetchPaidBrief();
    mkdirSync("receipts", { recursive: true });
    writeFileSync("receipts/latest-paid-call.json", `${JSON.stringify(result, null, 2)}\n`);
    printJson(result);
    return;
  }
  throw new Error(`Unknown command: ${command}. Use sample, quote, or paid-brief.`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
