import { useEffect, useMemo, useState } from "react";
import { readExchanges, uaeStocks } from "./stocks/search.ts";
import type { Exchange, Listed } from "./stocks/search.ts";
import usUrl from "./stocks/us.json?url";
import worldUrl from "./stocks/world.json?url";

type Lists = { uae: Listed[]; us: Listed[] | null; world: Listed[] | null };

async function download(url: string): Promise<Listed[]> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${response.status}`);
  return readExchanges((await response.json()) as Exchange[]);
}

/** The lists, each searchable as soon as it's here. */
export function useStocks() {
  const [lists, setLists] = useState<Lists>(() => ({
    uae: uaeStocks(),
    us: null,
    world: null,
  }));
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    const add = (part: "us" | "world", url: string) =>
      download(url).then(
        (stocks) => active && setLists((now) => ({ ...now, [part]: stocks })),
        () => active && setFailed(true),
      );
    void add("us", usUrl);
    void add("world", worldUrl);
    return () => {
      active = false;
    };
  }, []);
  const all = useMemo(
    () => [...lists.uae, ...(lists.us ?? []), ...(lists.world ?? [])],
    [lists],
  );
  return { all, failed, loading: !failed && !(lists.us && lists.world) };
}
