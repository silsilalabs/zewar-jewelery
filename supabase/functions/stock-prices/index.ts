// Prices for a signed-in person's US stocks and ETFs, asked for with their own Twelve Data
// key. The key is kept here and never sent back to the browser.
//
//   POST { "action": "connect", "key": "..." } -> { "connected": true }
//   POST { "action": "refresh" } -> { "updated": 3, "missing": ["TICKER"], "waiting": 0 }
//     with "problem": "key" | "limit" | "down" when Twelve Data refused or didn't answer.
//   POST { "action": "quote", "ticker": "TICKER" } -> { "price": 12500000, "at": "..." }
//     in millionths of a dollar, for a stock being added. Or { "problem": ... } as above,
//     and "missing" when there is no such price.
//
// A person's requests together ask about 8 tickers a minute at most, the free plan's
// limit, and a refresh skips any asked about in the last 15 minutes. "waiting" is how many are
// left for later.
import { createClient } from "jsr:@supabase/supabase-js@2";
import { rowToHolding } from "../../../src/holdingRows.ts";
import {
  PER_MINUTE,
  RECHECK_MS,
  canPrice,
  fetchQuote,
  isTicker,
  keyWorks,
} from "../../../src/stockPrices.ts";
import type { Refusal } from "../../../src/stockPrices.ts";

const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false, autoRefreshToken: false } },
);

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST",
};

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...CORS,
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
  });
}

/** How many of the `wanted` requests this person may make now. */
async function take(userId: string, wanted: number): Promise<number> {
  const { data, error } = await supabase.rpc("zewar_take_price_requests", {
    person: userId,
    wanted,
    per_minute: PER_MINUTE,
  });
  if (error) throw error;
  return data;
}

async function connect(userId: string, key: unknown): Promise<Response> {
  if (typeof key !== "string" || !/^[\x21-\x7e]{8,200}$/.test(key))
    return json(400, { error: "That doesn't look like a Twelve Data key." });
  let works;
  try {
    works = await keyWorks(key);
  } catch {
    return json(502, {
      error: "Twelve Data can't be reached right now. Try again in a minute.",
    });
  }
  if (!works)
    return json(400, {
      error: "Twelve Data didn't accept that key. Check it and try again.",
    });
  const { error } = await supabase
    .from("zewar_price_keys")
    .upsert({ user_id: userId, twelve_data_key: key });
  if (error) throw error;
  // Checking the key was a request too.
  await take(userId, 1);
  return json(200, { connected: true });
}

async function quote(userId: string, ticker: unknown): Promise<Response> {
  if (!isTicker(ticker)) return json(400, { error: "That isn't a ticker." });
  const { data: saved, error } = await supabase
    .from("zewar_price_keys")
    .select("twelve_data_key")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;
  if (!saved) return json(400, { error: "Add your Twelve Data key first." });
  if ((await take(userId, 1)) === 0) return json(200, { problem: "limit" });
  return json(200, await fetchQuote(ticker, saved.twelve_data_key));
}

async function refresh(userId: string): Promise<Response> {
  const [{ data: saved, error: keyError }, { data: rows, error }] =
    await Promise.all([
      supabase
        .from("zewar_price_keys")
        .select("twelve_data_key")
        .eq("user_id", userId)
        .maybeSingle(),
      supabase
        .from("zewar_holdings")
        .select("*, entries:zewar_holding_entries(*)")
        .eq("user_id", userId)
        .eq("market", "us"),
    ]);
  if (keyError ?? error) throw keyError ?? error;
  if (!saved) return json(400, { error: "Add your Twelve Data key first." });

  const checked = (row: { price_checked_at: string | null }) =>
    row.price_checked_at ? Date.parse(row.price_checked_at) : 0;
  const due = (rows ?? [])
    .filter((row) => {
      const holding = rowToHolding(row);
      return (
        holding && canPrice(holding) && Date.now() - checked(row) >= RECHECK_MS
      );
    })
    .sort((a, b) => checked(a) - checked(b));
  const now = due.length ? due.slice(0, await take(userId, due.length)) : [];
  const mark = async (ids: string[], at: string | null) => {
    const { error: failed } = await supabase
      .from("zewar_holdings")
      .update({ price_checked_at: at })
      .eq("user_id", userId)
      .in("id", ids);
    if (failed) throw failed;
  };
  // Marked before asking, so two open pages don't both spend requests on them.
  if (now.length)
    await mark(
      now.map((row) => row.id),
      new Date().toISOString(),
    );

  const missing: string[] = [];
  const refused: string[] = [];
  let updated = 0;
  let problem: Refusal | undefined;
  await Promise.all(
    now.map(async (row) => {
      const quote = await fetchQuote(row.ticker, saved.twelve_data_key);
      if ("problem" in quote) {
        if (quote.problem === "missing") missing.push(row.ticker);
        else {
          problem = quote.problem;
          refused.push(row.id);
        }
        return;
      }
      const { error: failed } = await supabase
        .from("zewar_holdings")
        .update({
          price_e6: quote.price,
          price_at: quote.at,
          price_source: "twelvedata",
        })
        .eq("user_id", userId)
        .eq("id", row.id)
        // The ticker may have been changed while the price was on its way.
        .eq("ticker", row.ticker);
      if (failed) throw failed;
      updated += 1;
    }),
  );
  // These were never answered, so they come first next time.
  if (refused.length) await mark(refused, null);
  return json(200, {
    updated,
    missing,
    waiting: due.length - now.length + refused.length,
    ...(problem ? { problem } : {}),
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json(405, { error: "Use POST." });
  const token = req.headers.get("Authorization")?.replace(/^Bearer /, "") ?? "";
  const { data } = await supabase.auth.getUser(token);
  if (!data.user) return json(401, { error: "Sign in first." });
  const body = await req.json().catch(() => null);
  try {
    if (body?.action === "connect")
      return await connect(data.user.id, body.key);
    if (body?.action === "quote") return await quote(data.user.id, body.ticker);
    if (body?.action === "refresh") return await refresh(data.user.id);
  } catch (error) {
    console.error(error);
    return json(500, { error: "Prices couldn't be updated just now." });
  }
  return json(400, { error: "Unknown action." });
});
