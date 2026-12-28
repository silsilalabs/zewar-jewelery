import { useEffect, useMemo, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { createCloudHoldings } from "./cloudHoldings.ts";
import { createCloudStore } from "./cloudStore.ts";
import type { HoldingStore } from "./holdingStore.ts";
import type { Holding } from "./holdings.ts";
import type { Piece } from "./metals.ts";
import { savedHoldings, savedPieces } from "./savedCopy.ts";
import type { SavedCopy } from "./savedCopy.ts";
import type { PieceStore } from "./store.ts";
import { getSupabase } from "./supabase.ts";

export type StoreChoice = {
  /** null while the session or the client is still loading. */
  store: PieceStore | null;
  holdings: HoldingStore | null;
  where: "device" | "account";
  /** What this device kept from the last visit, to show until the account answers. */
  copies: { pieces: SavedCopy<Piece>; holdings: SavedCopy<Holding> } | null;
};

/** Pieces and investments live in the signed-in account. Signed out, there is nothing to read or write. */
export function useAccountStore(
  session: Session | null | undefined,
  /** Whose records to expect while the session is being checked. */
  expectedId: string | null = null,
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

  const whose = userId ?? expectedId;
  const copies = useMemo(
    () =>
      whose
        ? { pieces: savedPieces(whose), holdings: savedHoldings(whose) }
        : null,
    [whose],
  );

  const mine = userId && cloud?.userId === userId ? cloud : null;
  return {
    store: mine?.store ?? null,
    holdings: mine?.holdings ?? null,
    where: "account",
    copies,
  };
}
