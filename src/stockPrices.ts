// US stock and ETF prices from Twelve Data (https://twelvedata.com/docs). The free plan
// allows 8 requests a minute and 800 a day, one for each ticker. supabase/functions/
// stock-prices runs this with the person's own key. Pure except for the two requests.
import { PRICE_PLACES, positionOf } from "./holdings.ts";
import type { Holding } from "./holdings.ts";

const API = "https://api.twelvedata.com";
export const PER_MINUTE = 8;
/** How long a price is kept before asking again. */
export const RECHECK_MS = 15 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 8000;

/** Whether an automatic price could exist for it: a US ticker that is still held. */
export function canPrice(holding: Holding): boolean {
  return (
    holding.market === "us" &&
    holding.ticker !== "" &&
    positionOf(holding.entries).units > 0
  );
}

/** Reasons that say nothing about the ticker, so it's worth asking again. */
export type Refusal = "key" | "limit" | "down";

export type Quote =
  | { price: number; at: string }
  /** Why there is none: a refused key, a used-up plan, no answer, or no such price. */
  | { problem: Refusal | "missing" };

/** Reads a Twelve Data quote for a ticker. Only a dollar price for that ticker is taken. */
export function parseQuote(body: unknown, ticker: string, now: Date): Quote {
  const r = (body && typeof body === "object" ? body : {}) as Record<
    string,
    unknown
  >;
  if (r.code === 401) return { problem: "key" };
  if (r.code === 429) return { problem: "limit" };
  if (Number(r.code) >= 500) return { problem: "down" };
  const close = Number(r.close);
  const price = Math.round(close * 10 ** PRICE_PLACES);
  if (
    String(r.symbol).toUpperCase() !== ticker.toUpperCase() ||
    r.currency !== "USD" ||
    !(price > 0) ||
    !Number.isSafeInteger(price)
  )
    return { problem: "missing" };
  const seconds = Number(r.last_quote_at ?? r.timestamp);
  const at =
    seconds > 0 && seconds * 1000 <= now.getTime()
      ? new Date(seconds * 1000)
      : now;
  return { price, at: at.toISOString() };
}

/** Whether text could be a US ticker, before a request is spent on it. */
export function isTicker(text: unknown): text is string {
  return typeof text === "string" && /^[A-Z0-9.-]{1,20}$/i.test(text);
}

async function ask(path: string, key: string): Promise<unknown> {
  const response = await fetch(API + path, {
    headers: { Authorization: `apikey ${key}` },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  const body = await response.json().catch(() => null);
  // Errors carry their code in the body; the status stands in when one doesn't.
  return response.ok ? body : { code: response.status, ...body };
}

export async function fetchQuote(ticker: string, key: string): Promise<Quote> {
  const query = new URLSearchParams({ symbol: ticker, country: "US" });
  try {
    return parseQuote(await ask(`/quote?${query}`, key), ticker, new Date());
  } catch {
    return { problem: "down" };
  }
}

/** Whether Twelve Data accepts a key. Throws when it can't be reached. */
export async function keyWorks(key: string): Promise<boolean> {
  const body = (await ask("/api_usage", key)) as { code?: number } | null;
  if (body?.code === 401 || body?.code === 403) return false;
  // Over the limit still means the key is a real one.
  if (body && (body.code === undefined || body.code === 429)) return true;
  throw new Error("Twelve Data didn't answer.");
}
