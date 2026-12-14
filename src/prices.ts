// Live gold price. xaus.com serves a free, keyless, CORS-open spot price
// (https://xaus.com/api). It is an indicative mid-market rate, not a shop's buy or sell price.
import { AED_PER_USD, TROY_OUNCE_GRAMS } from "./gold.ts";

export const SPOT_URL =
  "https://xaus.com/api/v1/spot?currency=AED&unit=gram&compact=1";
/** How long a fetched price is used before asking again. */
export const SPOT_MAX_AGE_MS = 15 * 60 * 1000;

export type Spot = {
  /** Fils per gram of fine gold. */
  filsPerFineGram: number;
  /** When the source says the price was set (ISO time). */
  asOf: string;
  /** When this app fetched it (ISO time). */
  fetchedAt: string;
  source: string;
  /** True when the source itself flagged the price as old. */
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

/**
 * Reads a xaus.com spot response. Uses the AED-per-gram price when the response
 * has one, and otherwise converts the US dollar price at the dirham peg. Returns null
 * when the response holds no usable price, so the caller keeps the last good one.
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
  // A gram of gold has not cost under AED 50 or over AED 5,000 in living memory; outside that the feed is wrong.
  if (aedPerGram === null || aedPerGram < 50 || aedPerGram > 5000) return null;
  const asOf =
    [state?.as_of, root.price_as_of, root.updated_at].find(
      (value): value is string =>
        typeof value === "string" && !Number.isNaN(Date.parse(value)),
    ) ?? fetchedAt.toISOString();
  return {
    filsPerFineGram: Math.round(aedPerGram * 100),
    asOf,
    fetchedAt: fetchedAt.toISOString(),
    source: "xaus.com",
    stale: root.stale === true || state?.status === "stale",
  };
}

export function isFresh(spot: Spot | null, now: Date): boolean {
  if (!spot) return false;
  return now.getTime() - Date.parse(spot.fetchedAt) < SPOT_MAX_AGE_MS;
}

export async function fetchSpot(signal?: AbortSignal): Promise<Spot> {
  const response = await fetch(SPOT_URL, {
    signal,
    headers: { Accept: "application/json" },
  });
  if (!response.ok)
    throw new Error(`The price service answered ${response.status}.`);
  const spot = parseSpot(await response.json(), new Date());
  if (!spot) throw new Error("The price service sent no usable gold price.");
  return spot;
}
