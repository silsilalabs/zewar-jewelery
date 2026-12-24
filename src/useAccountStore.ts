import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { createCloudHoldings } from "./cloudHoldings.ts";
import { createCloudStore } from "./cloudStore.ts";
import type { HoldingStore } from "./holdingStore.ts";
import type { PieceStore } from "./store.ts";
import { getSupabase } from "./supabase.ts";

export type StoreChoice = {
  /** null while the session or the client is still loading. */
  store: PieceStore | null;
  holdings: HoldingStore | null;
  where: "device" | "account";
};

/** Pieces and investments live in the signed-in account. Signed out, there is nothing to read or write. */
export function useAccountStore(
  session: Session | null | undefined,
): StoreChoice {
  const userId = session?.user.id ?? null;
  const [cloud, setCloud] = useState<{
    userId: string;
    store: PieceStore;
    holdings: HoldingStore;
  } | null>(null);

  useEffect(() => {
    if (!userId) return;
    const pending = getSupabase();
    if (!pending) return;
    let active = true;
    pending.then((supabase) => {
      if (active)
        setCloud({
          userId,
          store: createCloudStore(supabase, userId),
          holdings: createCloudHoldings(supabase, userId),
        });
    });
    return () => {
      active = false;
    };
  }, [userId]);

  const mine = userId && cloud?.userId === userId ? cloud : null;
  return {
    store: mine?.store ?? null,
    holdings: mine?.holdings ?? null,
    where: "account",
  };
}
