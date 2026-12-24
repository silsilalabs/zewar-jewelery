// Where investments are kept. The account's store and the demo's sit behind this interface.
import type { Entry, Holding } from "./holdings.ts";

export interface HoldingStore {
  list(): Promise<Holding[]>;
  /** Saves the holding itself. Its entries are saved one at a time with saveEntry. */
  save(holding: Holding): Promise<void>;
  remove(id: string): Promise<void>;
  saveEntry(holdingId: string, entry: Entry): Promise<void>;
  removeEntry(holdingId: string, entryId: string): Promise<void>;
  /** The id a holding or entry from a copy takes in this store, the same one every time. */
  adoptId(id: string): Promise<string>;
}

/** Investments held in memory, for the demo. Nothing is sent anywhere. */
export function createMemoryHoldings(initial: Holding[]): HoldingStore {
  const holdings = new Map(initial.map((h) => [h.id, structuredClone(h)]));
  return {
    async list() {
      return [...holdings.values()].map((h) => structuredClone(h));
    },
    async save(holding) {
      holdings.set(holding.id, {
        ...structuredClone(holding),
        entries: holdings.get(holding.id)?.entries ?? [],
      });
    },
    async remove(id) {
      holdings.delete(id);
    },
    async saveEntry(holdingId, entry) {
      const holding = holdings.get(holdingId);
      if (!holding) throw new Error("That investment doesn't exist.");
      holding.entries = [
        ...holding.entries.filter((e) => e.id !== entry.id),
        structuredClone(entry),
      ];
    },
    async removeEntry(holdingId, entryId) {
      const holding = holdings.get(holdingId);
      if (holding)
        holding.entries = holding.entries.filter((e) => e.id !== entryId);
    },
    async adoptId(id) {
      return id;
    },
  };
}
