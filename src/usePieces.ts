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
  /** Saves several, a few at a time. If one fails the rest stop, and the ones saved stay. */
  saveMany: (
    pieces: readonly Piece[],
    onSaved: (count: number) => void,
  ) => Promise<void>;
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
  const saveMany = useCallback(
    async (list: readonly Piece[], onSaved: (count: number) => void) => {
      const waiting = [...list];
      let saved = 0;
      let failed = false;
      async function work() {
        for (let piece; !failed && (piece = waiting.shift());) {
          try {
            await active.save(piece);
          } catch (problem) {
            failed = true;
            throw problem;
          }
          onSaved(++saved);
        }
      }
      // Waits for every save already on its way, so the list read next is complete.
      const results = await Promise.allSettled(Array.from({ length: 4 }, work));
      reload();
      const problem = results.find((r) => r.status === "rejected");
      if (problem) throw problem.reason;
    },
    [active, reload],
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
    saveMany,
    remove,
    reload,
  };
}
