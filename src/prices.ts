// Live metal prices, from two sources and a stored copy, tried in this order:
// 1. xaus.com serves free, keyless, CORS-open prices (https://xaus.com/api):
// gold in AED per gram and silver in US dollars per ounce from its spot endpoint, and
// platinum and palladium as daily closes from its chart endpoint.
// 2. gold-api.com (https://gold-api.com/docs), also free, keyless and CORS-open, fills in
// whatever xaus.com couldn't: all four metals in US dollars per ounce.
// 3. zewar_metal_prices in Supabase holds the last known prices, saved every half hour by
// supabase/functions/prices, which runs this same file.
// They are indicative mid-market rates, not a shop's buy or sell price.
import {
  AED_PER_USD,
  METALS,
  TROY_OUNCE_GRAMS,
  filsPerGramFromUsdPerOunce,
} from "./metals.ts";
import type { Metal } from "./metals.ts";

export const SPOT_URL = "https://xaus.com/api/v1/spot?currency=AED&unit=gram";
export function chartUrl(symbol: "silver" | "platinum" | "palladium"): string {
  return `https://xaus.com/api/v1/chart?symbol=${symbol}&range=5d&interval=1d`;
}
export function goldApiUrl(metal: Metal): string {
  return `https://api.gold-api.com/price/${GOLD_API_SYMBOLS[metal]}`;
}
const GOLD_API_SYMBOLS: Record<Metal, string> = {
  gold: "XAU",
  silver: "XAG",
  platinum: "XPT",
  palladium: "XPD",
};
/** How long one request may take before the next source is tried. */
const REQUEST_TIMEOUT_MS = 8000;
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
  /** Metals priced at their last daily close rather than live. */
  dailyClose?: Metal[];
  /** True when the source itself flagged the gold price as old. */
  stale: boolean;
  /** True when no source answered, so these are the last prices anyone fetched. */
  lastKnown?: boolean;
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

/** Reads a gold-api.com price response, in US dollars per ounce, as fils per fine gram. */
export function parseGoldApi(
  body: unknown,
  metal: Metal,
): { fils: number; asOf: string | null } | null {
  const root = record(body);
  if (
    !root ||
    root.symbol !== GOLD_API_SYMBOLS[metal] ||
    root.currency !== "USD"
  )
    return null;
  const price = finite(root.price);
  if (price === null) return null;
  const fils = sane(metal, filsPerGramFromUsdPerOunce(price) / 100);
  return fils === null ? null : { fils, asOf: dateText([root.updatedAt]) };
}

/** One row of zewar_metal_prices: a metal's last known price. */
export type StoredPrice = {
  metal: Metal;
  fils_per_gram: number;
  as_of: string;
  fetched_at: string;
  source: string;
};

/** Reads the stored prices as a last-known Spot. Null without a usable gold price. */
export function parseStored(body: unknown): Spot | null {
  if (!Array.isArray(body)) return null;
  const prices: Partial<Record<Metal, number>> = {};
  let gold: Record<string, unknown> | null = null;
  for (const item of body) {
    const row = record(item);
    const metal = row?.metal as Metal;
    if (!row || !Object.hasOwn(SANE_AED_PER_GRAM, metal)) continue;
    const price = finite(row.fils_per_gram);
    const fils = sane(metal, price === null ? null : price / 100);
    if (fils === null) continue;
    prices[metal] = fils;
    if (metal === "gold") gold = row;
  }
  const asOf = gold && dateText([gold.as_of]);
  const fetchedAt = gold && dateText([gold.fetched_at]);
  if (!gold || !asOf || !fetchedAt) return null;
  return {
    filsPerFineGram: prices,
    asOf,
    fetchedAt,
    source: String(gold.source),
    stale: false,
    lastKnown: true,
  };
}

/** The newer of this device's saved prices and the stored ones, for when no source answers. */
export function lastKnownSpot(
  saved: Spot | null,
  stored: Spot | null,
): Spot | null {
  if (!saved && !stored) return null;
  const newest =
    !stored || (saved && Date.parse(saved.asOf) >= Date.parse(stored.asOf))
      ? saved!
      : stored;
  const other = newest === saved ? stored : saved;
  return { ...mergeSpot(other, newest), lastKnown: true };
}

/**
 * Combines a new fetch with the last saved one, so a metal whose feed failed this
 * time keeps its last known price (and is listed in carried) instead of vanishing.
 */
export function mergeSpot(previous: Spot | null, next: Spot): Spot {
  if (!previous) return next;
  const carried: Metal[] = [...(next.carried ?? [])];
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
  if (!spot || spot.lastKnown) return false;
  return now.getTime() - Date.parse(spot.fetchedAt) < SPOT_MAX_AGE_MS;
}

async function getJson(
  url: string,
  signal?: AbortSignal,
  headers: Record<string, string> = {},
): Promise<unknown> {
  // Stands in for AbortSignal.any, which older phones lack.
  const controller = new AbortController();
  const abort = () => controller.abort(signal?.reason);
  if (signal?.aborted) abort();
  signal?.addEventListener("abort", abort);
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: "application/json", ...headers },
    });
    if (!response.ok)
      throw new Error(`The price service answered ${response.status}.`);
    return await response.json();
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", abort);
  }
}

/** The body, or null when the request fails for any reason. */
function tryJson(url: string, signal?: AbortSignal): Promise<unknown> {
  return getJson(url, signal).catch(() => null);
}

async function fetchXaus(signal?: AbortSignal): Promise<Spot | null> {
  const [spotBody, platinum, palladium] = await Promise.all([
    tryJson(SPOT_URL, signal),
    tryJson(chartUrl("platinum"), signal),
    tryJson(chartUrl("palladium"), signal),
  ]);
  const spot = parseSpot(spotBody, new Date());
  if (!spot) return null;
  const dailyClose: Metal[] = [];
  const add = (metal: Metal, body: unknown) => {
    const fils = parseChart(body, metal);
    if (fils === null) return;
    spot.filsPerFineGram[metal] = fils;
    dailyClose.push(metal);
  };
  add("platinum", platinum);
  add("palladium", palladium);
  if (spot.filsPerFineGram.silver === undefined)
    add("silver", await tryJson(chartUrl("silver"), signal));
  return dailyClose.length ? { ...spot, dailyClose } : spot;
}

async function fetchGoldApi(
  metals: readonly Metal[],
  signal?: AbortSignal,
): Promise<{ prices: Spot["filsPerFineGram"]; goldAsOf: string | null }> {
  const prices: Spot["filsPerFineGram"] = {};
  let goldAsOf: string | null = null;
  await Promise.all(
    metals.map(async (metal) => {
      const found = parseGoldApi(
        await tryJson(goldApiUrl(metal), signal),
        metal,
      );
      if (!found) return;
      prices[metal] = found.fils;
      if (metal === "gold") goldAsOf = found.asOf;
    }),
  );
  return { prices, goldAsOf };
}

/**
 * Today's prices from xaus.com, with gold-api.com filling in what it didn't have, or
 * replacing it when its gold price is missing or marked old. Gold must load; the other
 * metals are added when they do.
 */
export async function fetchSpot(signal?: AbortSignal): Promise<Spot> {
  const first = await fetchXaus(signal);
  signal?.throwIfAborted();
  const missing =
    !first || first.stale
      ? METALS
      : METALS.filter((metal) => first.filsPerFineGram[metal] === undefined);
  if (first && !missing.length) return first;
  const { prices, goldAsOf } = await fetchGoldApi(missing, signal);
  signal?.throwIfAborted();
  if (prices.gold !== undefined) {
    const now = new Date().toISOString();
    const spot: Spot = {
      filsPerFineGram: prices,
      asOf: goldAsOf ?? now,
      fetchedAt: now,
      source: "gold-api.com",
      stale: false,
    };
    // xaus.com's gold was old, but a metal only it had still beats no price.
    const kept = METALS.filter(
      (metal) =>
        prices[metal] === undefined &&
        first?.filsPerFineGram[metal] !== undefined,
    );
    if (!first || !kept.length) return spot;
    for (const metal of kept) prices[metal] = first.filsPerFineGram[metal];
    const daily = kept.filter((metal) => first.dailyClose?.includes(metal));
    const old = kept.filter((metal) => !daily.includes(metal));
    return {
      ...spot,
      source: `${spot.source} and ${first.source}`,
      ...(daily.length ? { dailyClose: daily } : {}),
      ...(old.length ? { carried: old } : {}),
    };
  }
  if (!first) throw new Error("No live gold price could be reached.");
  // A price marked old is still better than none, so xaus.com's own prices stay.
  return Object.keys(prices).length
    ? {
        ...first,
        filsPerFineGram: { ...prices, ...first.filsPerFineGram },
        source: `${first.source} and gold-api.com`,
      }
    : first;
}

/** The last prices our own server saved, or null when there are none to be had. */
export async function fetchStored(
  backend: { url: string; key: string } | null,
  signal?: AbortSignal,
): Promise<Spot | null> {
  if (!backend) return null;
  try {
    return parseStored(
      await getJson(
        `${backend.url}/rest/v1/zewar_metal_prices?select=metal,fils_per_gram,as_of,fetched_at,source`,
        signal,
        { apikey: backend.key },
      ),
    );
  } catch {
    return null;
  }
}
