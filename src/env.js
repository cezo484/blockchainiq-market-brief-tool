import { existsSync, readFileSync } from "node:fs";

export function parseDotEnv(text) {
  const values = {};
  for (const rawLine of String(text).split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (key) values[key] = value;
  }
  return values;
}

export function loadDotEnv(path = ".env", env = process.env) {
  if (!existsSync(path)) return env;
  const values = parseDotEnv(readFileSync(path, "utf8"));
  for (const [key, value] of Object.entries(values)) {
    if (env[key] === undefined) env[key] = value;
  }
  return env;
}

export function requirePrivateKey(env = process.env) {
  const key = env.AGENT_PRIVATE_KEY?.trim();
  if (!key) {
    throw new Error("AGENT_PRIVATE_KEY is not set. Set it in the shell or in a local .env file.");
  }
  if (!/^0x[0-9a-fA-F]{64}$/.test(key)) {
    throw new Error("AGENT_PRIVATE_KEY must be a 0x-prefixed 32-byte hex private key.");
  }
  return key;
}
