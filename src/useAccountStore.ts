import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { createCloudStore } from "./cloudStore.ts";
import { localStore, type PieceStore } from "./store.ts";
import { getSupabase } from "./supabase.ts";

export type StoreChoice = {
  /** null while the session or the client is still loading. */
  store: PieceStore | null;
  where: "device" | "account";
};

/** Pieces live in the account when someone is signed in, and on this device otherwise. */
export function useAccountStore(
  session: Session | null | undefined,
): StoreChoice {
  const userId = session?.user.id ?? null;
  const [cloud, setCloud] = useState<{
    userId: string;
    store: PieceStore;
  } | null>(null);

  useEffect(() => {
    if (!userId) return;
    const pending = getSupabase();
    if (!pending) return;
    let active = true;
    pending.then((supabase) => {
      if (active)
        setCloud({ userId, store: createCloudStore(supabase, userId) });
    });
    return () => {
      active = false;
    };
  }, [userId]);

  if (session === undefined) return { store: null, where: "device" };
  if (!userId) return { store: localStore, where: "device" };
  return {
    store: cloud?.userId === userId ? cloud.store : null,
    where: "account",
  };
}
