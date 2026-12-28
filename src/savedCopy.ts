// The last pieces and investments the account gave, kept on this device so the next visit
// can show them at once while the current ones load. Signing out deletes them.
import { normalizeHolding } from "./holdings.ts";
import type { Holding } from "./holdings.ts";
import type { Piece } from "./metals.ts";
import { normalizePiece } from "./pieces.ts";
import { product } from "./product.ts";

/** Records kept on this device for one person. */
export type SavedCopy<T> = {
  /** Null when there is no copy, or it isn't this person's. */
  read(): T[] | null;
  write(items: readonly T[]): void;
};

type Storage = Pick<
  globalThis.Storage,
  "getItem" | "setItem" | "removeItem" | "key" | "length"
>;

const PREFIX = `${product.storagePrefix}-copy-`;

function savedCopy<T>(
  kind: string,
  userId: string,
  normalize: (raw: unknown) => T | null,
  given?: Storage,
): SavedCopy<T> {
  const key = `${PREFIX}${kind}`;
  // Where storage is blocked, even naming it throws, so it's only looked up inside a try.
  const storage = () => given ?? localStorage;
  return {
    read() {
      try {
        const copy = JSON.parse(storage().getItem(key) ?? "null");
        if (copy?.userId !== userId || !Array.isArray(copy.items)) return null;
        const items = (copy.items as unknown[]).map(normalize);
        // A record this version can't read would leave the totals short, so none are shown.
        return items.every((item) => item !== null) ? (items as T[]) : null;
      } catch {
        return null;
      }
    },
    write(items) {
      try {
        storage().setItem(key, JSON.stringify({ userId, items }));
      } catch {
        // Full or switched off. An old copy mustn't outlive the records it came from.
        try {
          storage().removeItem(key);
        } catch {
          // Nothing was kept, so there is nothing to remove.
        }
      }
    },
  };
}

export const savedPieces = (userId: string, storage?: Storage) =>
  savedCopy<Piece>("pieces", userId, normalizePiece, storage);

export const savedHoldings = (userId: string, storage?: Storage) =>
  savedCopy<Holding>("holdings", userId, normalizeHolding, storage);

/** Deletes every copy from this device. */
export function forgetCopies(storage?: Storage): void {
  try {
    const from = storage ?? localStorage;
    const keys = Array.from({ length: from.length }, (_, i) => from.key(i));
    for (const key of keys) if (key?.startsWith(PREFIX)) from.removeItem(key);
  } catch {
    // Without storage no copy was ever kept.
  }
}

/** Whether two lists hold the same records in the same order. */
export function sameRecords<T>(a: readonly T[], b: readonly T[]): boolean {
  return a === b || JSON.stringify(a) === JSON.stringify(b);
}
