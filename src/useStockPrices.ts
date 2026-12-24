import { useCallback, useEffect, useRef, useState } from "react";
import type { Session, SupabaseClient } from "@supabase/supabase-js";
import type { Holding } from "./holdings.ts";
import { RECHECK_MS, canPrice } from "./stockPrices.ts";
import type { Quote, Refusal } from "./stockPrices.ts";
import { getSupabase } from "./supabase.ts";

export type StockPricesState = {
  /** Whether a Twelve Data key is saved, or null while that isn't known. */
  connected: boolean | null;
  loading: boolean;
  /** What went wrong with the last update, in plain words. */
  problem: string | null;
  refresh: () => void;
  /** The latest price of a US ticker that isn't recorded yet. */
  quote: (ticker: string) => Promise<Quote>;
  /** Saves a key. Rejects with a plain message when it isn't accepted. */
  connect: (key: string) => Promise<void>;
  disconnect: () => Promise<void>;
};

type Refreshed = {
  updated: number;
  missing: string[];
  waiting: number;
  problem?: Refusal;
};

const LATER = "US prices couldn't be updated just now.";

async function call<T>(
  supabase: SupabaseClient,
  body: Record<string, unknown>,
): Promise<T> {
  const { data, error } = await supabase.functions.invoke("stock-prices", {
    body,
  });
  if (!error) return data as T;
  // The function explains itself in its answer, which the client keeps to one side.
  const said = await (error.context as Response | undefined)
    ?.json?.()
    .catch(() => null);
  throw new Error(typeof said?.error === "string" ? said.error : LATER);
}

function describe({ problem, missing }: Refreshed): string | null {
  if (problem === "key")
    return "Twelve Data no longer accepts your key. Add it again in Settings.";
  if (problem === "limit")
    return "Your free Twelve Data plan has reached its limit for now. The last prices are kept.";
  if (problem === "down")
    return "Twelve Data can't be reached right now. The last prices are kept.";
  if (missing.length)
    return `No US price was found for ${missing.join(", ")}. Check the ticker, or enter the price yourself.`;
  return null;
}

/** Keeps the signed-in person's US prices up to date with their own Twelve Data key. */
export function useStockPrices(
  session: Session | null | undefined,
  holdings: readonly Holding[] | null,
  /** Shows the new prices once they're saved. */
  onUpdated: () => void,
): StockPricesState {
  const userId = session?.user.id ?? null;
  // Kept with whose it is, so one account's answer is never shown for another.
  const [known, setKnown] = useState<{ userId: string; on: boolean } | null>(
    null,
  );
  const [loading, setLoading] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const connected = known && known.userId === userId ? known.on : null;
  const last = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const current = useRef(userId);
  useEffect(() => {
    current.current = userId;
    setProblem(null);
    return () => clearTimeout(timer.current);
  }, [userId]);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    void (async () => {
      const supabase = await getSupabase();
      const answer = await supabase
        ?.from("zewar_price_keys")
        .select("user_id")
        .maybeSingle();
      if (active && answer && !answer.error)
        setKnown({ userId, on: answer.data !== null });
    })();
    return () => {
      active = false;
    };
  }, [userId]);

  const refresh = useCallback(async () => {
    const supabase = await getSupabase();
    if (!supabase || !userId) return;
    clearTimeout(timer.current);
    last.current = Date.now();
    setLoading(true);
    try {
      const done = await call<Refreshed>(supabase, { action: "refresh" });
      if (current.current !== userId) return;
      setProblem(describe(done));
      if (done.updated) onUpdated();
      // The free plan allows a few each minute, so the rest follow in the next one.
      if (done.waiting && !done.problem)
        timer.current = setTimeout(() => void refresh(), 61_000);
    } catch (error) {
      if (current.current === userId)
        setProblem(error instanceof Error ? error.message : LATER);
    } finally {
      setLoading(false);
    }
  }, [userId, onUpdated]);

  // Ask on arrival, and again when a US ticker is added or changed.
  const tickers = (holdings ?? [])
    .filter(canPrice)
    .map((h) => h.ticker)
    .sort()
    .join();
  useEffect(() => {
    if (connected && tickers) void refresh();
  }, [connected, tickers, refresh]);

  // Coming back to an open page counts as arriving, once the prices are old enough.
  useEffect(() => {
    if (!connected || !tickers) return;
    const again = () => {
      if (
        document.visibilityState === "visible" &&
        Date.now() - last.current > RECHECK_MS
      )
        void refresh();
    };
    document.addEventListener("visibilitychange", again);
    return () => document.removeEventListener("visibilitychange", again);
  }, [connected, tickers, refresh]);

  const quote = useCallback(async (ticker: string): Promise<Quote> => {
    const supabase = await getSupabase();
    if (!supabase) return { problem: "down" };
    try {
      return await call<Quote>(supabase, { action: "quote", ticker });
    } catch {
      return { problem: "down" };
    }
  }, []);

  const connect = useCallback(
    async (key: string) => {
      const supabase = await getSupabase();
      if (!supabase || !userId) throw new Error(LATER);
      await call(supabase, { action: "connect", key });
      setProblem(null);
      setKnown({ userId, on: true });
    },
    [userId],
  );
  const disconnect = useCallback(async () => {
    const supabase = await getSupabase();
    if (!supabase || !userId) return;
    const { error } = await supabase
      .from("zewar_price_keys")
      .delete()
      .eq("user_id", userId);
    if (error) throw new Error("The key couldn't be removed. Try again.");
    clearTimeout(timer.current);
    setProblem(null);
    setKnown({ userId, on: false });
  }, [userId]);

  return {
    connected,
    loading,
    problem,
    refresh: () => void refresh(),
    quote,
    connect,
    disconnect,
  };
}
