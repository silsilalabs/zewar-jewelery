// Saves the last known metal prices in zewar_metal_prices, for when no live source answers.
// The database calls this every half hour (see the metal_prices migration). It takes no
// input and skips the fetch when prices are under ten minutes old, so it needs no password.
//
//   POST -> { "saved": ["gold", ...] } | { "skipped": true }
import { createClient } from "jsr:@supabase/supabase-js@2";
import { fetchSpot } from "../../../src/prices.ts";

const MIN_GAP_MS = 10 * 60 * 1000;

const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false, autoRefreshToken: false } },
);

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
  });
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json(405, { error: "Use POST." });

  const { data: gold, error: readError } = await supabase
    .from("zewar_metal_prices")
    .select("fetched_at")
    .eq("metal", "gold")
    .maybeSingle();
  if (readError) {
    console.error(readError);
    return json(500, { error: "The stored prices couldn't be read." });
  }
  if (gold && Date.now() - Date.parse(gold.fetched_at) < MIN_GAP_MS)
    return json(200, { skipped: true });

  let spot;
  try {
    spot = await fetchSpot();
  } catch (error) {
    // The rows already there stay as the last known prices.
    console.error(error);
    return json(502, { error: "No live gold price could be reached." });
  }

  // Only metals priced this time are written, so the others keep their last known price.
  const rows = Object.entries(spot.filsPerFineGram)
    .filter(([metal]) => !spot.carried?.some((old) => old === metal))
    .map(([metal, fils]) => ({
      metal,
      fils_per_gram: fils,
      as_of: spot.asOf,
      fetched_at: spot.fetchedAt,
      source: spot.source,
    }));
  const { error } = await supabase.from("zewar_metal_prices").upsert(rows);
  if (error) {
    console.error(error);
    return json(500, { error: "The prices couldn't be saved." });
  }
  return json(200, { saved: rows.map((row) => row.metal) });
});
