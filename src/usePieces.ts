import { useCallback } from "react";
import type { Piece } from "./metals.ts";
import { localStore } from "./store.ts";
import type { SavedCopy } from "./savedCopy.ts";
import { savedThumbs } from "./savedThumbs.ts";
import type { PieceStore } from "./store.ts";
import { useStored } from "./useStored.ts";

export type PiecesState = {
  pieces: Piece[] | null;
  /** True while `pieces` are the ones kept from the last visit, which may be out of date. */
  saved: boolean;
  error: string | null;
  store: PieceStore;
  save: (piece: Piece) => Promise<void>;
  remove: (id: string) => Promise<void>;
  /** Where the pieces are kept: this browser, or the signed-in account. */
  where: "device" | "account";
  reload: () => void;
};

export const STILL_LOADING =
  "Your account is still loading. Try again in a moment.";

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
  getThumb: savedThumbs.get,
  removePhoto: async () => {},
};

export function usePieces(
  store: PieceStore | null = localStore,
  where: "device" | "account" = "device",
  copy: SavedCopy<Piece> | null = null,
): PiecesState {
  const { items, saved, error, reload, show } = useStored(
    store,
    where,
    where === "account"
      ? "Your pieces couldn't be loaded from your account. Check your connection and reload."
      : "Your pieces couldn't be read from this device's storage.",
    copy,
  );
  const active = store ?? notReady;
  const save = useCallback(
    async (piece: Piece) => {
      const next = { ...piece, updated: new Date().toISOString() };
      await active.save(next);
      show((all) => [...all.filter((p) => p.id !== next.id), next]);
      reload();
    },
    [active, reload, show],
  );
  const remove = useCallback(
    async (id: string) => {
      await active.remove(id);
      show((all) => all.filter((p) => p.id !== id));
      reload();
    },
    [active, reload, show],
  );
  return {
    pieces: items,
    saved,
    error,
    store: active,
    where,
    save,
    remove,
    reload,
  };
}
