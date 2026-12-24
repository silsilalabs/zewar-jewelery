// The search box above a new investment. Picking a stock or ETF fills in its details, and
// one that isn't in the list can still be typed in.
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import {
  Button,
  List,
  ListItem,
  Panel,
  PanelBody,
  SearchField,
  Text,
} from "@silsilalabs/ui";
import { HOLDING_KINDS } from "../holdings.ts";
import { readExchanges, searchStocks, uaeStocks } from "../stocks/search.ts";
import type { Exchange, Listed, Stock } from "../stocks/search.ts";
import usUrl from "../stocks/us.json?url";
import worldUrl from "../stocks/world.json?url";

type Lists = { uae: Listed[]; us: Listed[] | null; world: Listed[] | null };

async function download(url: string): Promise<Listed[]> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${response.status}`);
  return readExchanges((await response.json()) as Exchange[]);
}

/** The lists, each searchable as soon as it's here. */
function useStocks() {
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

export function StockFinder({
  onPick,
  onOwn,
}: {
  onPick: (stock: Stock) => void;
  /** Called with what was typed, to add something that isn't in the list. */
  onOwn: (name: string) => void;
}) {
  const { all, failed, loading } = useStocks();
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<Stock | null>(null);
  const status = useRef<HTMLDivElement>(null);
  const searched = useDeferredValue(query.trim());
  const found = useMemo(() => searchStocks(all, searched), [all, searched]);

  function pick(stock: Stock) {
    setPicked(stock);
    setQuery("");
    onPick(stock);
    // The row that was pressed goes away, so the keyboard carries on from here.
    status.current?.focus();
  }

  return (
    <Panel>
      <PanelBody>
        <SearchField
          label="Find a stock or ETF"
          placeholder="Company, fund or ticker"
          autoComplete="off"
          maxLength={120}
          loading={loading && query !== ""}
          value={query}
          onChange={(text) => {
            setQuery(text);
            setPicked(null);
          }}
          onSubmit={() => found[0] && pick(found[0])}
        />
        {found.length > 0 && query && (
          <List divided aria-label="Matches">
            {found.map((stock) => (
              <ListItem
                key={`${stock.place} ${stock.ticker} ${stock.currency}`}
                title={stock.name}
                subtitle={[
                  stock.ticker,
                  HOLDING_KINDS[stock.kind],
                  stock.place,
                  stock.currency,
                ].join(" · ")}
                onPress={() => pick(stock)}
              />
            ))}
          </List>
        )}
        <div ref={status} tabIndex={-1} role="status">
          {" "}
          <Text variant="caption" tone="muted">
            {picked
              ? `Filled in ${picked.name} (${picked.ticker}). Check the details below.`
              : failed
                ? "The full list couldn't be loaded. You can fill in the details below yourself."
                : searched && !found.length && !loading
                  ? `Nothing in the list matches “${searched}”.`
                  : "Pick one and its details fill in. If it isn't in the list, fill them in yourself below."}
          </Text>
        </div>
        {searched && query && (
          <div>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                onOwn(query.trim());
                setQuery("");
              }}
            >
              Add “{query.trim()}” yourself
            </Button>
          </div>
        )}
      </PanelBody>
    </Panel>
  );
}
