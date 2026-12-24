// Zewar's side of the Sifr link (docs/sifr-link.md). Only Sifr's server calls this, so it
// sends no CORS headers. It checks its own credentials: a one-time code for "exchange",
// and the link token as a Bearer header for everything else.
//
//   POST { "action": "exchange", "code": "ZW-ABCD-EFGH-JKMN" }  -> { "token": "zwt_..." }
//   POST { "action": "summary" }        -> { "asOf", "canImport", "holdings": [...],
//                                          "shares": {...}, "investments": [...] }
//   POST { "action": "import", "holdings": [...] }              -> { "ids": ["..."] }
//   POST { "action": "revoke" }                                 -> { "revoked": true }
//
// The summary has only what the person chose to share. Jewellery is totals for each metal and
// purity, which Sifr values with the same live price it uses for its own metals. Stocks, ETFs
// and property are listed by name, already valued in dirhams by the same code as Zewar's pages.
import { createClient } from "jsr:@supabase/supabase-js@2";
import type { StoredHolding } from "../../../src/holdingRows.ts";
import { sharedInvestments, sharedKinds } from "../../../src/sifrSummary.ts";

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

async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(text),
  );
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function newToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const text = btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
  return `zwt_${text}`;
}

// Messages raised on purpose in the SQL functions are safe to pass on; anything else isn't.
function failure(error: { code?: string; message: string }): Response {
  if (
    error.code === "P0001" ||
    error.code === "42501" ||
    error.code === "22023"
  ) {
    return json(400, { error: error.message });
  }
  if (error.code?.startsWith("23") || error.code?.startsWith("22")) {
    return json(400, {
      error: "One of the holdings has a value Zewar can't store.",
    });
  }
  console.error(error);
  return json(500, { error: "Zewar couldn't do that just now." });
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json(405, { error: "Use POST." });
  const text = await req.text();
  if (text.length > 100_000)
    return json(413, { error: "That request is too large." });
  let body: Record<string, unknown>;
  try {
    body = JSON.parse(text);
  } catch {
    return json(400, { error: "Send JSON." });
  }

  if (body.action === "exchange") {
    if (typeof body.code !== "string" || body.code.length > 40) {
      return json(400, { error: "Enter the code from Zewar." });
    }
    const token = newToken();
    const { data, error } = await supabase.rpc("zewar_exchange_link_code", {
      p_code: body.code,
      p_token_hash: await sha256Hex(token),
    });
    if (error) return failure(error);
    if (!data)
      return json(400, {
        error: "That code isn't right. Check it and try again.",
      });
    return json(200, { token });
  }

  const header = req.headers.get("Authorization") ?? "";
  const token = header.startsWith("Bearer zwt_") ? header.slice(7) : "";
  if (!token || token.length > 100) return json(401, { error: "disconnected" });
  const tokenHash = await sha256Hex(token);

  if (body.action === "revoke") {
    const { data, error } = await supabase.rpc("zewar_link_revoke", {
      p_token_hash: tokenHash,
    });
    if (error) return failure(error);
    return json(200, { revoked: data === true });
  }

  const { data: owners, error: ownerError } = await supabase.rpc(
    "zewar_link_owner",
    { p_token_hash: tokenHash },
  );
  if (ownerError) return failure(ownerError);
  if (!owners?.length) return json(401, { error: "disconnected" });

  if (body.action === "summary") {
    const { data, error } = await supabase.rpc("zewar_link_holdings", {
      p_token_hash: tokenHash,
    });
    if (error) return failure(error);
    const shares = {
      jewellery: owners[0].share_jewellery === true,
      investments: owners[0].share_investments === true,
      property: owners[0].share_property === true,
    };
    const kinds = sharedKinds(shares);
    let investments: ReturnType<typeof sharedInvestments> = [];
    if (kinds.length) {
      const { data: rows, error: rowsError } = await supabase
        .from("zewar_holdings")
        .select("*, entries:zewar_holding_entries(*)")
        .eq("user_id", owners[0].user_id)
        .eq("include_in_sifr", true)
        .in("kind", kinds)
        .order("created_at");
      if (rowsError) return failure(rowsError);
      try {
        investments = sharedInvestments(rows as StoredHolding[]);
      } catch (e) {
        console.error(e);
        return json(500, { error: "Zewar couldn't do that just now." });
      }
    }
    return json(200, {
      asOf: new Date().toISOString(),
      canImport: owners[0].can_import === true,
      holdings: (data ?? []).map((row: Record<string, unknown>) => ({
        metal: row.metal,
        fineness: Number(row.fineness),
        pieceCount: Number(row.piece_count),
        weightMg: Number(row.weight_mg),
        stonesFils: Number(row.stones_value),
        costFils: Number(row.price_paid),
      })),
      shares,
      investments,
    });
  }

  if (body.action === "import") {
    if (!Array.isArray(body.holdings))
      return json(400, { error: "Send the holdings as a list." });
    const { data, error } = await supabase.rpc("zewar_link_import", {
      p_token_hash: tokenHash,
      p_holdings: body.holdings,
    });
    if (error) return failure(error);
    return json(200, { ids: data ?? [] });
  }

  return json(400, { error: "Unknown action." });
});
