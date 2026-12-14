import { useCallback, useEffect, useRef, useState } from "react";
import type { Piece } from "./metals.ts";
import { localStore } from "./store.ts";
import type { PieceStore } from "./store.ts";

export type PiecesState = {
  pieces: Piece[] | null;
  error: string | null;
  store: PieceStore;
  save: (piece: Piece) => Promise<void>;
  remove: (id: string) => Promise<void>;
  /** Where the pieces are kept: this browser, or the signed-in account. */
  where: "device" | "account";
  reload: () => void;
};

const STILL_LOADING = "Your account is still loading. Try again in a moment.";

// Stands in while the account's store is still loading, so nothing is written to the
// wrong place in that moment.
const notReady: PieceStore = {
  list: async () => [],
  get: async () => null,
  save: async () => {
    throw new Error(STILL_LOADING);
  },
  remove: async () => {
    throw new Error(STILL_LOADING);
  },
  putPhoto: async () => {
    throw new Error(STILL_LOADING);
  },
  getPhoto: async () => null,
  removePhoto: async () => {},
};

export function usePieces(
  store: PieceStore | null = localStore,
  where: "device" | "account" = "device",
): PiecesState {
  // Each result is kept with the store it came from, so a slow answer from one store
  // (say, the account just after signing out) is never shown for another.
  const [loaded, setLoaded] = useState<{
    store: PieceStore;
    pieces: Piece[];
  } | null>(null);
  const [failed, setFailed] = useState<{
    store: PieceStore;
    message: string;
  } | null>(null);
  const storeRef = useRef(store);
  const latest = useRef(0);
  useEffect(() => {
    storeRef.current = store;
  }, [store]);

  const load = useCallback(() => {
    if (!store) return;
    const target = store;
    const mine = ++latest.current;
    const stale = () => storeRef.current !== target || latest.current !== mine;
    target
      .list()
      .then((list) => {
        if (stale()) return;
        setLoaded({ store: target, pieces: list });
        setFailed(null);
      })
      .catch(() => {
        if (stale()) return;
        setFailed({
          store: target,
          message:
            where === "account"
              ? "Your pieces couldn't be loaded from your account. Check your connection and reload."
              : "Your pieces couldn't be read from this device's storage.",
        });
      });
  }, [store, where]);

  useEffect(load, [load]);

  // Pieces in an account can change elsewhere (another device, or a move from Sifr), so
  // look again whenever the page comes back into view.
  useEffect(() => {
    if (where !== "account" || !store) return;
    const again = () => {
      if (document.visibilityState === "visible") load();
    };
    window.addEventListener("focus", again);
    document.addEventListener("visibilitychange", again);
    return () => {
      window.removeEventListener("focus", again);
      document.removeEventListener("visibilitychange", again);
    };
  }, [where, store, load]);

  const active = store ?? notReady;
  const save = useCallback(
    async (piece: Piece) => {
      await active.save({ ...piece, updated: new Date().toISOString() });
      load();
    },
    [active, load],
  );
  const remove = useCallback(
    async (id: string) => {
      await active.remove(id);
      load();
    },
    [active, load],
  );
  return {
    pieces: store && loaded?.store === store ? loaded.pieces : null,
    error: store && failed?.store === store ? failed.message : null,
    store: active,
    where,
    save,
    remove,
    reload: load,
  };
}
