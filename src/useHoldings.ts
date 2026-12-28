import { useMemo } from "react";
import type { EntryGroup } from "./bulk/holdings.ts";
import type { HoldingStore } from "./holdingStore.ts";
import type { Entry, Holding } from "./holdings.ts";
import type { SavedCopy } from "./savedCopy.ts";
import { STILL_LOADING } from "./usePieces.ts";
import { useStored } from "./useStored.ts";

export type HoldingsState = {
  /** Null until they have loaded. */
  holdings: Holding[] | null;
  /** True while `holdings` are the ones kept from the last visit, which may be out of date. */
  saved: boolean;
  error: string | null;
  reload: () => void;
  save: (holding: Holding) => Promise<void>;
  remove: (id: string) => Promise<void>;
  saveEntry: (holdingId: string, entry: Entry) => Promise<void>;
  removeEntry: (holdingId: string, entryId: string) => Promise<void>;
  /** Adds holdings from a copy with their entries. Ones already here are left as they are. */
  addCopies: (copies: readonly Holding[]) => Promise<number>;
  /** Adds records, and the holdings they're of when new. One holding's records go in together. */
  addEntries: (
    groups: readonly EntryGroup[],
    onSaved: (count: number) => void,
  ) => Promise<void>;
};

export function useHoldings(
  store: HoldingStore | null,
  where: "device" | "account",
  copy: SavedCopy<Holding> | null = null,
): HoldingsState {
  const { items, saved, error, reload, show } = useStored(
    store,
    where,
    "Your investments couldn't be loaded. Check your connection and reload.",
    copy,
  );
  const actions = useMemo(() => {
    /** Runs a change, then shows what the store holds, even if the change failed part-way. */
    async function change<T>(work: (store: HoldingStore) => Promise<T>) {
      if (!store) throw new Error(STILL_LOADING);
      try {
        return await work(store);
      } finally {
        reload();
      }
    }
    return {
      save: (holding: Holding) =>
        change(async (s) => {
          await s.save(holding);
          // Saving a holding leaves its entries as they are.
          show((all) => {
            const old = all.find((h) => h.id === holding.id);
            const next = { ...holding, entries: old?.entries ?? [] };
            return [...all.filter((h) => h !== old), next];
          });
        }),
      remove: (id: string) =>
        change(async (s) => {
          await s.remove(id);
          show((all) => all.filter((h) => h.id !== id));
        }),
      saveEntry: (holdingId: string, entry: Entry) =>
        change((s) => s.saveEntry(holdingId, entry)),
      removeEntry: (holdingId: string, entryId: string) =>
        change((s) => s.removeEntry(holdingId, entryId)),
      addCopies: (copies: readonly Holding[]) =>
        change(async (s) => {
          const known = new Set((await s.list()).map((h) => h.id));
          let added = 0;
          for (const copy of copies) {
            const id = await s.adoptId(copy.id);
            if (known.has(id)) continue;
            await s.save({ ...copy, id });
            try {
              for (const entry of copy.entries)
                await s.saveEntry(id, {
                  ...entry,
                  id: await s.adoptId(entry.id),
                });
            } catch (problem) {
              // Half a history would show a wrong profit, so it goes and can be added again.
              await s.remove(id).catch(() => {});
              throw problem;
            }
            added += 1;
          }
          return added;
        }),
      addEntries: (
        groups: readonly EntryGroup[],
        onSaved: (count: number) => void,
      ) =>
        change(async (s) => {
          let saved = 0;
          for (const { holding, isNew, entries } of groups) {
            const started: Entry[] = [];
            try {
              if (isNew) await s.save(holding);
              for (const entry of entries) {
                started.push(entry);
                await s.saveEntry(holding.id, entry);
              }
            } catch (problem) {
              // Half a history would show a wrong profit, so it goes and can be added again.
              if (isNew) await s.remove(holding.id).catch(() => {});
              else
                for (const entry of started)
                  await s.removeEntry(holding.id, entry.id).catch(() => {});
              throw problem;
            }
            saved += entries.length;
            onSaved(saved);
          }
        }),
    };
  }, [store, reload, show]);
  return { holdings: items, saved, error, reload, ...actions };
}
