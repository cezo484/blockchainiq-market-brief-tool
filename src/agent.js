import { generateText, isStepCount } from "ai";
import { openai } from "@ai-sdk/openai";
import { loadDotEnv } from "./env.js";
import { marketBriefTool } from "./tool.js";

loadDotEnv();

if (!process.env.OPENAI_API_KEY) {
  console.error("OPENAI_API_KEY is not set. The paid-brief command does not need a model key.");
  process.exit(1);
}

const modelId = process.env.AI_MODEL || "gpt-4o-mini";
const prompt =
  process.argv.slice(2).join(" ") ||
  "Use the market brief tool once, then give a short risk summary. Do not give investment advice.";

const result = await generateText({
  model: openai(modelId),
  tools: { marketBrief: marketBriefTool },
  stopWhen: isStepCount(3),
  prompt,
});

console.log(result.text);
