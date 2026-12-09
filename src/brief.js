import {
  BASE_NETWORK,
  BASE_USDC,
  BIQ_PAY_TO,
  MAX_BRIEF_PRICE_ATOMIC,
} from "./constants.js";

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function sameAddress(a, b) {
  return String(a).toLowerCase() === String(b).toLowerCase();
}

export function decodeBase64Json(header, label) {
  if (!header) throw new Error(`${label} header is missing.`);
  let parsed;
  try {
    parsed = JSON.parse(Buffer.from(header, "base64").toString("utf8"));
  } catch {
    throw new Error(`${label} header is not valid base64 JSON.`);
  }
  if (!isObject(parsed)) throw new Error(`${label} header did not decode to an object.`);
  return parsed;
}

export function selectBriefPaymentRequirement(paymentRequired) {
  if (!isObject(paymentRequired) || !Array.isArray(paymentRequired.accepts)) {
    throw new Error("PAYMENT-REQUIRED header has no accepts list.");
  }
  const match = paymentRequired.accepts.find((req) => {
    if (!isObject(req)) return false;
    if (req.scheme !== "exact") return false;
    if (req.network !== BASE_NETWORK) return false;
    if (!sameAddress(req.asset, BASE_USDC)) return false;
    if (!sameAddress(req.payTo, BIQ_PAY_TO)) return false;
    try {
      return BigInt(req.amount) <= MAX_BRIEF_PRICE_ATOMIC;
    } catch {
      return false;
    }
  });
  if (!match) {
    throw new Error("No acceptable Base USDC payment option at or below $0.01 was offered.");
  }
  return match;
}

export function decodePaymentResponseHeader(header) {
  const receipt = decodeBase64Json(header, "PAYMENT-RESPONSE");
  if (receipt.success !== true) {
    throw new Error("PAYMENT-RESPONSE did not report a successful settlement.");
  }
  if (!receipt.transaction || typeof receipt.transaction !== "string") {
    throw new Error("PAYMENT-RESPONSE has no transaction hash.");
  }
  return {
    success: true,
    transaction: receipt.transaction,
    network: receipt.network ?? null,
    payer: receipt.payer ?? null,
    amount: receipt.amount ?? null,
  };
}

function numberOrNull(value) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function average(values) {
  const present = values.filter((value) => value !== null);
  if (present.length === 0) return null;
  return present.reduce((sum, value) => sum + value, 0) / present.length;
}

function extremeMove(coins, key, mode) {
  let best = null;
  for (const coin of coins) {
    const value = coin[key];
    if (value === null) continue;
    if (!best) {
      best = { symbol: coin.symbol, [key]: value };
      continue;
    }
    const current = best[key];
    const better =
      mode === "strongest"
        ? value > current
        : mode === "weakest"
          ? value < current
          : Math.abs(value) > Math.abs(current);
    if (better) best = { symbol: coin.symbol, [key]: value };
  }
  return best;
}

function trendLabel(coin) {
  const moves = [coin.change24h, coin.change7d, coin.change30d];
  if (moves.some((move) => move === null)) return "incomplete";
  if (moves.every((move) => move > 0)) return "aligned-up";
  if (moves.every((move) => move < 0)) return "aligned-down";
  return "mixed";
}

function formatPercent(value) {
  if (value === null) return "n/a";
  const sign = value > 0 ? "+" : "";
  return `${sign}${value.toFixed(2)}%`;
}

export function summarizeBrief(payload) {
  if (!isObject(payload) || !isObject(payload.data)) {
    throw new Error("Brief response has no data object.");
  }
  const { data } = payload;
  if (!Array.isArray(data.coins) || data.coins.length === 0) {
    throw new Error("Brief response has no coins list.");
  }
  const coins = data.coins.map((coin) => {
    if (!isObject(coin) || typeof coin.symbol !== "string") {
      throw new Error("Brief response contains a malformed coin entry.");
    }
    const summary = {
      symbol: coin.symbol.toUpperCase(),
      price: numberOrNull(coin.price),
      change24h: numberOrNull(coin.change24h),
      change7d: numberOrNull(coin.change7d),
      change30d: numberOrNull(coin.change30d),
      marketCapRank: numberOrNull(coin.marketCapRank),
    };
    return { ...summary, trend: trendLabel(summary) };
  });
  coins.sort((a, b) => (a.marketCapRank ?? 9999) - (b.marketCapRank ?? 9999));

  const biggest24hMove = extremeMove(coins, "change24h", "absolute");

  const events = Array.isArray(data.events) ? data.events : [];
  const highImportanceEvents = events
    .filter((event) => isObject(event) && Number(event.importance) >= 3)
    .map((event) => ({
      date: event.date ?? null,
      time: event.time ?? null,
      title: event.title ?? null,
      category: event.category ?? null,
      importance: Number(event.importance),
    }));

  const flags = Array.isArray(data.flags)
    ? data.flags.filter((flag) => typeof flag === "string")
    : [];
  const eventCount = typeof payload.eventCount === "number" ? payload.eventCount : events.length;
  const flagCount = typeof payload.flagCount === "number" ? payload.flagCount : flags.length;

  const advancers24h = coins.filter((coin) => coin.change24h !== null && coin.change24h > 0).length;
  const decliners24h = coins.filter((coin) => coin.change24h !== null && coin.change24h < 0).length;
  const unchanged24h = coins.filter((coin) => coin.change24h === 0).length;
  const metrics = {
    coinCount: coins.length,
    advancers24h,
    decliners24h,
    unchanged24h,
    averageChange24h: average(coins.map((coin) => coin.change24h)),
    averageChange7d: average(coins.map((coin) => coin.change7d)),
    averageChange30d: average(coins.map((coin) => coin.change30d)),
    strongest24h: extremeMove(coins, "change24h", "strongest"),
    weakest24h: extremeMove(coins, "change24h", "weakest"),
    strongest7d: extremeMove(coins, "change7d", "strongest"),
    weakest7d: extremeMove(coins, "change7d", "weakest"),
    strongest30d: extremeMove(coins, "change30d", "strongest"),
    weakest30d: extremeMove(coins, "change30d", "weakest"),
    alignedUp: coins.filter((coin) => coin.trend === "aligned-up").map((coin) => coin.symbol),
    alignedDown: coins.filter((coin) => coin.trend === "aligned-down").map((coin) => coin.symbol),
    mixedTrend: coins.filter((coin) => coin.trend === "mixed").map((coin) => coin.symbol),
  };

  const breadthLine =
    advancers24h + decliners24h + unchanged24h === 0
      ? "24h breadth is unavailable in this brief."
      : `${advancers24h} of ${coins.length} tracked coins rose over 24h, ${decliners24h} fell.`;
  const headline = biggest24hMove
    ? `${biggest24hMove.symbol} had the largest 24h move at ${formatPercent(biggest24hMove.change24h)}.`
    : "No 24h price move was available in this brief.";

  const takeaways = [headline, breadthLine];
  if (metrics.strongest24h && metrics.weakest24h) {
    takeaways.push(
      `24h range: ${metrics.strongest24h.symbol} ${formatPercent(metrics.strongest24h.change24h)} to ${metrics.weakest24h.symbol} ${formatPercent(metrics.weakest24h.change24h)}.`,
    );
  }
  if (highImportanceEvents.length > 0) {
    takeaways.push(`${highImportanceEvents.length} high-importance event(s) are on the calendar.`);
  }
  if (flags.length > 0) {
    takeaways.push(`${flags.length} risk flag(s) were reported by Blockchain IQ.`);
  }

  return {
    asOf: data.asOf ?? null,
    headline,
    coins,
    biggest24hMove,
    metrics,
    sections: {
      marketPulse: {
        headline,
        breadth24h: breadthLine,
        averageChange24h: metrics.averageChange24h,
        averageChange7d: metrics.averageChange7d,
        averageChange30d: metrics.averageChange30d,
      },
      leadersAndLaggards: {
        strongest24h: metrics.strongest24h,
        weakest24h: metrics.weakest24h,
        biggest24hMove,
      },
      trendMix: {
        alignedUp: metrics.alignedUp,
        alignedDown: metrics.alignedDown,
        mixed: metrics.mixedTrend,
      },
      riskWatch: {
        flags,
        flagCount,
        highImportanceEventCount: highImportanceEvents.length,
      },
      events: highImportanceEvents,
    },
    takeaways,
    highImportanceEvents,
    flags,
    eventCount,
    flagCount,
  };
}

export function buildFocusBriefing(summary, focus = "overview") {
  const safeSummary = isObject(summary) ? summary : {};
  const takeaways = Array.isArray(safeSummary.takeaways) ? safeSummary.takeaways : [];
  const flags = Array.isArray(safeSummary.flags) ? safeSummary.flags : [];
  const events = Array.isArray(safeSummary.highImportanceEvents)
    ? safeSummary.highImportanceEvents
    : [];
  const headline =
    typeof safeSummary.headline === "string"
      ? safeSummary.headline
      : "Market brief received.";

  if (focus === "risk") {
    return {
      focus,
      headline,
      bullets: [
        ...takeaways.slice(0, 2),
        flags.length > 0 ? `Risk flags: ${flags.join(" ")}` : "No risk flags were reported.",
        events.length > 0
          ? `${events.length} high-importance event(s) need attention.`
          : "No high-importance events were reported.",
      ],
      watchItems: [...flags, ...events.map((event) => event.title).filter(Boolean)],
    };
  }

  if (focus === "events") {
    return {
      focus,
      headline,
      bullets: [
        events.length > 0
          ? `${events.length} high-importance event(s) are scheduled.`
          : "No high-importance events were reported.",
        ...events.map((event) =>
          [event.date, event.time, event.title].filter(Boolean).join(" "),
        ),
      ],
      watchItems: events.map((event) => event.title).filter(Boolean),
    };
  }

  return {
    focus: "overview",
    headline,
    bullets: takeaways.length > 0 ? takeaways.slice(0, 4) : [headline],
    watchItems: [...flags, ...events.map((event) => event.title).filter(Boolean)],
  };
}

export function summarizeSample(payload) {
  if (!isObject(payload) || !isObject(payload.data)) {
    throw new Error("Sample response has no data object.");
  }
  const { data } = payload;
  const metric = (name) => {
    const item = data[name];
    if (!isObject(item) || typeof item.value !== "number") {
      throw new Error(`Sample response is missing ${name}.`);
    }
    return { value: item.value, unit: item.unit ?? null, basis: item.basis ?? null };
  };
  return {
    chain: data.chain ?? null,
    title: data.title ?? null,
    asOf: data.asOf ?? null,
    transactions: metric("transactions"),
    activeAddresses: metric("activeAddresses"),
    fees: metric("fees"),
    refreshedAt: data.refreshedAt ?? null,
  };
}
