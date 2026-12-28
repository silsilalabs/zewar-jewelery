import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { sameRecords } from "./savedCopy.ts";
import type { SavedCopy } from "./savedCopy.ts";

type Source<T> = { list(): Promise<T[]> };

/**
 * The records in a store. Each result is kept with the store it came from, so a slow answer
 * from one store (say, the account just after signing out) is never shown for another.
 *
 * With a `copy`, the records it holds are shown until the store answers. They may be out of
 * date, so `saved` is true then, and nothing should be edited from them.
 */
export function useStored<T>(
  store: Source<T> | null,
  where: "device" | "account",
  problem: string,
  copy: SavedCopy<T> | null = null,
): {
  items: T[] | null;
  saved: boolean;
  error: string | null;
  reload: () => void;
  /**
   * Shows a change that the store has already accepted, without waiting to read it back.
   * It belongs to the store it was made for, so it does nothing once another is shown.
   */
  show: (change: (items: T[]) => T[]) => void;
} {
  const kept = useMemo(() => copy?.read() ?? null, [copy]);
  const [loaded, setLoaded] = useState<{
    store: Source<T>;
    items: T[];
  } | null>(null);
  const [failed, setFailed] = useState<Source<T> | null>(null);
  const storeRef = useRef(store);
  const latest = useRef(0);
  useEffect(() => {
    storeRef.current = store;
  }, [store]);

  const load = useCallback(() => {
    // A change that finishes after the store was switched must not start a read of the old one.
    if (!store || storeRef.current !== store) return;
    const mine = ++latest.current;
    const stale = () => storeRef.current !== store || latest.current !== mine;
    store
      .list()
      .then((items) => {
        if (stale()) return;
        // The answer is usually what's on screen already. Keeping the same list then means
        // nothing is drawn again.
        setLoaded((now) => {
          const shown = now?.store === store ? now.items : kept;
          return {
            store,
            items: shown && sameRecords(shown, items) ? shown : items,
          };
        });
        setFailed(null);
        copy?.write(items);
      })
      .catch(() => {
        if (!stale()) setFailed(store);
      });
  }, [store, copy, kept]);

  useEffect(load, [load]);

  // Records in an account can change elsewhere (another device, or a move from Sifr), so
  // look again whenever the page comes back into view.
  useEffect(() => {
    if (where !== "account" || !store) return;
    let asked = 0;
    const again = () => {
      // Returning to the page usually fires both events, and one look is enough.
      if (document.visibilityState !== "visible" || Date.now() - asked < 1000)
        return;
      asked = Date.now();
      load();
    };
    window.addEventListener("focus", again);
    document.addEventListener("visibilitychange", again);
    return () => {
      window.removeEventListener("focus", again);
      document.removeEventListener("visibilitychange", again);
    };
  }, [where, store, load]);

  const show = useCallback(
    (change: (items: T[]) => T[]) =>
      setLoaded((now) =>
        now && now.store === store
          ? { store: now.store, items: change(now.items) }
          : now,
      ),
    [store],
  );

  const current = store && loaded?.store === store ? loaded.items : null;
  return {
    items: current ?? kept,
    saved: !current && kept !== null,
    error: store && failed === store ? problem : null,
    reload: load,
    show,
  };
}
