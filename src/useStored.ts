import { useCallback, useEffect, useRef, useState } from "react";

type Source<T> = { list(): Promise<T[]> };

/**
 * The records in a store. Each result is kept with the store it came from, so a slow answer
 * from one store (say, the account just after signing out) is never shown for another.
 */
export function useStored<T>(
  store: Source<T> | null,
  where: "device" | "account",
  problem: string,
): { items: T[] | null; error: string | null; reload: () => void } {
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
    if (!store) return;
    const mine = ++latest.current;
    const stale = () => storeRef.current !== store || latest.current !== mine;
    store
      .list()
      .then((items) => {
        if (stale()) return;
        setLoaded({ store, items });
        setFailed(null);
      })
      .catch(() => {
        if (!stale()) setFailed(store);
      });
  }, [store]);

  useEffect(load, [load]);

  // Records in an account can change elsewhere (another device, or a move from Sifr), so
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

  return {
    items: store && loaded?.store === store ? loaded.items : null,
    error: store && failed === store ? problem : null,
    reload: load,
  };
}
