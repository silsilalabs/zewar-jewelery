import { useCallback, useEffect, useState } from "react";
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

export function usePieces(
  store: PieceStore | null = localStore,
  where: "device" | "account" = "device",
): PiecesState {
  const [pieces, setPieces] = useState<Piece[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const active = store ?? localStore;

  const load = useCallback(() => {
    if (!store) {
      setPieces(null);
      return;
    }
    setError(null);
    let current = true;
    store
      .list()
      .then((list) => {
        if (current) setPieces(list);
      })
      .catch(() => {
        if (current)
          setError(
            where === "account"
              ? "Your pieces couldn't be loaded from your account. Check your connection and reload."
              : "Your pieces couldn't be read from this device's storage.",
          );
      });
    return () => {
      current = false;
    };
  }, [store, where]);

  useEffect(load, [load]);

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
  return { pieces, error, store: active, where, save, remove, reload: load };
}
