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
};

export function usePieces(store: PieceStore = localStore): PiecesState {
  const [pieces, setPieces] = useState<Piece[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    store
      .list()
      .then(setPieces)
      .catch(() =>
        setError("Your pieces couldn't be read from this device's storage."),
      );
  }, [store]);

  useEffect(load, [load]);

  const save = useCallback(
    async (piece: Piece) => {
      await store.save({ ...piece, updated: new Date().toISOString() });
      load();
    },
    [store, load],
  );
  const remove = useCallback(
    async (id: string) => {
      await store.remove(id);
      load();
    },
    [store, load],
  );
  return { pieces, error, store, save, remove };
}
