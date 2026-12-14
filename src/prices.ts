// Live metal prices. xaus.com serves free, keyless, CORS-open prices (https://xaus.com/api):
// gold in AED per gram and silver in US dollars per ounce from its spot endpoint, and
// platinum and palladium as daily closes from its chart endpoint. They are indicative
// mid-market rates, not a shop's buy or sell price.
import {
  AED_PER_USD,
  TROY_OUNCE_GRAMS,
  filsPerGramFromUsdPerOunce,
} from "./metals.ts";
import type { Metal } from "./metals.ts";

export const SPOT_URL = "https://xaus.com/api/v1/spot?currency=AED&unit=gram";
export function chartUrl(symbol: "silver" | "platinum" | "palladium"): string {
  return `https://xaus.com/api/v1/chart?symbol=${symbol}&range=5d&interval=1d`;
}
/** How long a fetched price is used before asking again. */
export const SPOT_MAX_AGE_MS = 15 * 60 * 1000;

/** AED per gram of fine metal outside which a feed is plainly wrong. */
const SANE_AED_PER_GRAM: Record<Metal, [number, number]> = {
  gold: [50, 5000],
  silver: [0.5, 100],
  platinum: [20, 1000],
  palladium: [20, 1000],
};

export type Spot = {
  /** Fils per gram of fine metal, for each metal the source priced. Gold is always there. */
  filsPerFineGram: Partial<Record<Metal, number>>;
  /** When the source says the gold price was set (ISO time). */
  asOf: string;
  /** When this app fetched it (ISO time). */
  fetchedAt: string;
  source: string;
  /** Metals whose price couldn't be refreshed and is kept from an earlier fetch. */
  carried?: Metal[];
  /** True when the source itself flagged the gold price as old. */
  stale: boolean;
};

function finite(value: unknown): number | null {
  const n = typeof value === "string" ? Number(value) : value;
  return typeof n === "number" && Number.isFinite(n) && n > 0 ? n : null;
}

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object"
    ? (value as Record<string, unknown>)
    : null;
}

function sane(metal: Metal, aedPerGram: number | null): number | null {
  if (aedPerGram === null) return null;
  const [low, high] = SANE_AED_PER_GRAM[metal];
  return aedPerGram >= low && aedPerGram <= high
    ? Math.round(aedPerGram * 100)
    : null;
}

function dateText(values: unknown[]): string | null {
  return (
    values.find(
      (value): value is string =>
        typeof value === "string" && !Number.isNaN(Date.parse(value)),
    ) ?? null
  );
}

/**
 * Reads a xaus.com spot response. Gold uses the AED-per-gram price when the response has
 * one, and otherwise converts the US dollar price at the dirham peg; silver converts
 * silver_usd_oz. Returns null when there is no usable gold price, so the caller keeps the
 * last good one.
 */
export function parseSpot(body: unknown, fetchedAt: Date): Spot | null {
  const root = record(body);
  if (!root) return null;
  const xau = record(root.xau);
  const state = record(root.data_state);
  if (state?.status === "unavailable") return null;
  let aedPerGram: number | null = null;
  if (
    xau &&
    String(xau.currency).toUpperCase() === "AED" &&
    String(xau.unit).toLowerCase() === "gram"
  ) {
    aedPerGram = finite(xau.price);
  }
  if (aedPerGram === null) {
    const usdGram = finite(root.per_gram_usd);
    const usdOunce = finite(root.spot_usd_oz);
    if (usdGram !== null) aedPerGram = usdGram * AED_PER_USD;
    else if (usdOunce !== null)
      aedPerGram = (usdOunce * AED_PER_USD) / TROY_OUNCE_GRAMS;
  }
  const gold = sane("gold", aedPerGram);
  if (gold === null) return null;
  const prices: Partial<Record<Metal, number>> = { gold };
  const silverOunce = finite(root.silver_usd_oz);
  const silver = sane(
    "silver",
    silverOunce === null
      ? null
      : (silverOunce * AED_PER_USD) / TROY_OUNCE_GRAMS,
  );
  if (silver !== null) prices.silver = silver;
  return {
    filsPerFineGram: prices,
    asOf:
      dateText([state?.as_of, root.price_as_of, root.updated_at]) ??
      fetchedAt.toISOString(),
    fetchedAt: fetchedAt.toISOString(),
    source: "xaus.com",
    stale: root.stale === true || state?.status === "stale",
  };
}

/** Reads a xaus.com chart response: the last daily close, in US dollars per ounce, as fils per fine gram. */
export function parseChart(body: unknown, metal: Metal): number | null {
  const root = record(body);
  if (!root) return null;
  if (record(root.data_state)?.status === "unavailable") return null;
  if (
    root.currency !== undefined &&
    String(root.currency).toUpperCase() !== "USD"
  )
    return null;
  if (!Array.isArray(root.points)) return null;
  for (let i = root.points.length - 1; i >= 0; i--) {
    const close = finite(record(root.points[i])?.c);
    if (close !== null) {
      const fils = filsPerGramFromUsdPerOunce(close);
      return sane(metal, fils / 100);
    }
  }
  return null;
}

/**
 * Combines a new fetch with the last saved one, so a metal whose feed failed this
 * time keeps its last known price (and is listed in carried) instead of vanishing.
 */
export function mergeSpot(previous: Spot | null, next: Spot): Spot {
  if (!previous) return next;
  const carried: Metal[] = [];
  const prices = { ...next.filsPerFineGram };
  for (const metal of Object.keys(previous.filsPerFineGram) as Metal[]) {
    const old = previous.filsPerFineGram[metal];
    if (prices[metal] === undefined && typeof old === "number") {
      prices[metal] = old;
      carried.push(metal);
    }
  }
  return carried.length ? { ...next, filsPerFineGram: prices, carried } : next;
}

export function isFresh(spot: Spot | null, now: Date): boolean {
  if (!spot) return false;
  return now.getTime() - Date.parse(spot.fetchedAt) < SPOT_MAX_AGE_MS;
}

async function getJson(url: string, signal?: AbortSignal): Promise<unknown> {
  const response = await fetch(url, {
    signal,
    headers: { Accept: "application/json" },
  });
  if (!response.ok)
    throw new Error(`The price service answered ${response.status}.`);
  return response.json();
}

/** Gold must load; silver, platinum and palladium are added when their prices load too. */
export async function fetchSpot(signal?: AbortSignal): Promise<Spot> {
  const [spotBody, ...charts] = await Promise.allSettled([
    getJson(SPOT_URL, signal),
    getJson(chartUrl("platinum"), signal),
    getJson(chartUrl("palladium"), signal),
  ]);
  if (spotBody.status === "rejected") throw spotBody.reason;
  const spot = parseSpot(spotBody.value, new Date());
  if (!spot) throw new Error("The price service sent no usable gold price.");
  const others: Metal[] = ["platinum", "palladium"];
  charts.forEach((result, i) => {
    if (result.status !== "fulfilled") return;
    const fils = parseChart(result.value, others[i]);
    if (fils !== null) spot.filsPerFineGram[others[i]] = fils;
  });
  if (spot.filsPerFineGram.silver === undefined) {
    try {
      const fils = parseChart(
        await getJson(chartUrl("silver"), signal),
        "silver",
      );
      if (fils !== null) spot.filsPerFineGram.silver = fils;
    } catch {
      // Silver stays unpriced this time.
    }
  }
  return spot;
}
