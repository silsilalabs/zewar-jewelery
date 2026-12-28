// Turns spreadsheet rows into purchases, sales and dividends, grouped by what they're of.
// Pure, tested in test/bulk.test.mjs.
import {
  ENTRY_TYPES,
  HOLDING_KINDS,
  MARKETS,
  PRICE_PLACES,
  UNIT_PLACES,
  blankHolding,
  entriesProblem,
  fixedRate,
  formatPrice,
  formatUnits,
  marketCurrency,
  parseDecimal,
  positionOf,
} from "../holdings.ts";
import type { Entry, EntryType, Holding, Market } from "../holdings.ts";
import type { Stock } from "../stocks/search.ts";
import {
  headingUnit,
  isIncluded,
  markTotals,
  readCells,
  rowKeys,
} from "./columns.ts";
import type { Field, Layout, ReadRow } from "./columns.ts";
import {
  isCurrency,
  plainWords,
  readDate,
  readMoney,
  readQuantity,
} from "./values.ts";
import type { DateOrder } from "./values.ts";

export type HoldingField =
  | "ticker"
  | "name"
  | "type"
  | "date"
  | "units"
  | "price"
  | "amount"
  | "fee"
  | "currency"
  | "rate"
  | "market"
  | "kind"
  | "broker";

const field = (field: HoldingField, label: string, headings = "") => ({
  field,
  label,
  headings: headings.split("|"),
});

export const HOLDING_FIELDS: readonly Field<HoldingField>[] = [
  field("ticker", "Ticker", "symbol|stock symbol|code|instrument"),
  field(
    "name",
    "Name",
    "company|stock|fund|security|security name|company name|description|investment",
  ),
  field(
    "type",
    "Bought, sold or dividend",
    "type|action|side|transaction|transaction type|buy sell|activity|what happened",
  ),
  field(
    "date",
    "Date",
    "trade date|transaction date|purchase date|date bought|date time",
  ),
  field("units", "Units", "quantity|qty|shares|no of shares|number of shares"),
  field(
    "price",
    "Price of one unit",
    "price|unit price|price per share|share price|price per unit|trade price",
  ),
  field(
    "amount",
    "Total amount",
    "amount|total|net amount|gross amount|dividend amount|amount before tax",
  ),
  field(
    "fee",
    "Fees or tax",
    "fee|fees|commission|commissions|charges|tax|fees and tax|tax withheld",
  ),
  field("currency", "Currency", "ccy"),
  field(
    "rate",
    "Exchange rate to AED",
    "exchange rate|fx rate|rate|dirhams for 1",
  ),
  field("market", "Market", "exchange|country"),
  field("kind", "Stock or ETF", "kind|asset class|asset type|security type"),
  field("broker", "Broker", "platform|account"),
];

const ENTRY_WORDS: Record<string, EntryType> = {
  buy: "buy",
  bought: "buy",
  purchase: "buy",
  purchased: "buy",
  b: "buy",
  sell: "sell",
  sold: "sell",
  sale: "sell",
  s: "sell",
  dividend: "dividend",
  dividends: "dividend",
  "cash dividend": "dividend",
  div: "dividend",
};

const MARKET_WORDS: Record<string, Market> = {
  us: "us",
  usa: "us",
  "united states": "us",
  nasdaq: "us",
  nyse: "us",
  "nyse arca": "us",
  arca: "us",
  amex: "us",
  uae: "uae",
  dubai: "uae",
  "abu dhabi": "uae",
  dfm: "uae",
  adx: "uae",
};

const marketIn = (text: string): Market | null => {
  const plain = plainWords(text).join(" ");
  if (!plain) return null;
  return (
    MARKET_WORDS[plain] ??
    (Object.keys(MARKETS) as Market[]).find(
      (m) => plainWords(MARKETS[m]).join(" ") === plain,
    ) ??
    "other"
  );
};

const plainTicker = (text: string) => text.toUpperCase().replace(/[-/ ]/g, ".");

/** The first word of a company's name, which stays the same between markets. */
const firstWord = (name: string) =>
  plainWords(name).find((w) => w !== "the") ?? "";

/**
 * The listed stock a ticker means, or the ones it could mean. One company on several markets
 * is taken as its US or UAE listing, but two companies sharing a ticker are never chosen between.
 */
function lookUp(
  listed: ReadonlyMap<string, readonly Stock[]>,
  row: {
    ticker: string;
    name: string;
    market: Market | null;
    currency: string;
  },
): Stock | Stock[] | null {
  const fits = (listed.get(plainTicker(row.ticker)) ?? []).filter(
    (s) =>
      (!row.market || s.market === row.market) &&
      (!row.currency || s.currency === row.currency),
  );
  const named = fits.filter((s) => firstWord(s.name) === firstWord(row.name));
  const left = named.length ? named : fits;
  const near = left.filter((s) => s.market !== "other");
  const [first] = near.length ? near : left;
  if (!first) return null;
  const others = left.filter(
    (s) =>
      firstWord(s.name) !== firstWord(first.name) ||
      // With no US or UAE listing to prefer, the currency has to be the same too.
      (s.currency !== first.currency && (!near.length || near.includes(s))),
  );
  return others.length ? [first, ...others] : first;
}

/** Stocks by ticker, for looking many up at once. */
export function byTicker(
  stocks: readonly Stock[],
): ReadonlyMap<string, readonly Stock[]> {
  const map = new Map<string, Stock[]>();
  for (const stock of stocks) {
    const key = plainTicker(stock.ticker);
    const there = map.get(key);
    if (there) there.push(stock);
    else map.set(key, [stock]);
  }
  return map;
}

export type HoldingRow = ReadRow<HoldingField> & {
  /** Null until the row can be read. */
  entry: Entry | null;
  /** The one it belongs to: one already recorded, or a new one shared by its rows. */
  holding: Holding | null;
  isNew: boolean;
};

export type EntryGroup = { holding: Holding; isNew: boolean; entries: Entry[] };

const plainName = (text: string) => plainWords(text).join(" ");

/** The recorded holdings a row could be about. A different broker is a different holding. */
function matching(
  holdings: readonly Holding[],
  row: {
    ticker: string;
    name: string;
    market: Market | null;
    currency: string;
    broker: string;
  },
): Holding[] {
  const found = holdings.filter(
    (h) =>
      h.kind !== "property" &&
      (!row.market || h.market === row.market) &&
      (!row.currency || h.currency === row.currency) &&
      (row.ticker && h.ticker
        ? plainTicker(h.ticker) === plainTicker(row.ticker)
        : row.name !== "" && plainName(h.name) === plainName(row.name)),
  );
  if (!row.broker) return found;
  const broker = plainName(row.broker);
  const same = found.filter((h) => plainName(h.broker) === broker);
  return same.length ? same : found.filter((h) => !h.broker);
}

export function readHoldings(
  layout: Layout<HoldingField>,
  {
    existing,
    listed,
    order,
    today,
    choices,
    idFor,
  }: {
    existing: readonly Holding[];
    listed: ReadonlyMap<string, readonly Stock[]>;
    order: DateOrder;
    today: string;
    /** Rows put in or left out by hand, by key. */
    choices: ReadonlyMap<string, boolean>;
    /** The same id for the same thing every time, so a second try never adds it twice. */
    idFor: (key: string) => string;
  },
): HoldingRow[] {
  const keys = rowKeys(layout.rows);
  const unit = Object.fromEntries(
    layout.fields.map((f, i) => [
      f,
      layout.heading === null ? "" : headingUnit(layout.names[i]),
    ]),
  ) as Partial<Record<HoldingField, string>>;
  const now = Date.now();
  /** New holdings met so far, joined by later rows about the same thing. */
  const fresh: Holding[] = [];

  const rows = layout.rows.map((row, index): HoldingRow => {
    const { cells, problems } = readCells(row, layout);
    const notes: string[] = [];
    const cell = (f: HoldingField) => cells[f] ?? "";
    const wrong = (f: HoldingField, text: string) => {
      if (!problems.some((p) => p.field === f))
        problems.push({ field: f, text });
    };

    // What happened, and when.
    const typeText = plainName(cell("type"));
    let type: EntryType | null = "buy";
    if (!layout.fields.includes("type")) notes.push("Read as bought.");
    else {
      type = Object.hasOwn(ENTRY_WORDS, typeText)
        ? ENTRY_WORDS[typeText]
        : null;
      if (!type)
        wrong(
          "type",
          typeText
            ? `“${cell("type")}” isn't Bought, Sold or Dividend.`
            : "Say if it was Bought, Sold or a Dividend.",
        );
    }
    const date = readDate(cell("date"), order);
    if (!date)
      wrong(
        "date",
        cell("date")
          ? `“${cell("date")}” isn't a date like 25/12/2024.`
          : "Add the date.",
      );
    else if (date > today) wrong("date", "That date is in the future.");

    // Money, and the currency it's written in.
    const written = new Set<string>();
    const money = (f: "price" | "amount" | "fee"): number | null => {
      if (!cell(f)) return null;
      const read = readMoney(cell(f), PRICE_PLACES, unit[f]);
      if (typeof read === "string") {
        wrong(f, read);
        return null;
      }
      if (read.currency) written.add(read.currency);
      // Brokers show money paid out as below zero.
      if (read.negative && !(f === "amount" && type === "buy")) {
        wrong(f, "An amount can't be below zero.");
        return null;
      }
      return read.value;
    };
    const amount = money("amount");
    let price = money("price");
    const fee = money("fee") ?? 0;

    let units: number | null = null;
    if (cell("units") && type !== "dividend") {
      const q = readQuantity(cell("units"));
      units =
        q &&
        /^(shares?|units?)?$/i.test(q.unit) &&
        // Brokers often show a sale's units as below zero.
        (!q.negative || type === "sell")
          ? parseDecimal(q.digits, UNIT_PLACES)
          : null;
      if (!units)
        wrong("units", `“${cell("units")}” isn't a number of units, like 2.5.`);
    }

    // What it's of.
    const [, place, code] = /^([a-z ]+):(.+)$/i.exec(cell("ticker")) ?? [
      "",
      "",
      cell("ticker"),
    ];
    const ticker = code.trim().toUpperCase();
    const givenName = cell("name");
    const broker = cell("broker");
    let market = marketIn(cell("market") || place);
    let currency = cell("currency").toUpperCase();
    if (cell("currency") === "GBp" || currency === "GBX") {
      wrong(
        "currency",
        "That's in pence. Change the prices to pounds and GBP.",
      );
      currency = "GBP";
    } else if (currency && !isCurrency(currency)) {
      wrong("currency", `“${currency}” isn't a currency, like USD or AED.`);
      currency = "";
    }
    if (
      written.size > 1 ||
      (currency && written.size && !written.has(currency))
    )
      wrong("currency", "The amounts are in more than one currency.");
    currency ||= [...written][0] ?? "";
    if (ticker.length > 20) wrong("ticker", "That ticker is too long.");
    if (givenName.length > 120)
      wrong("name", "The name is longer than 120 letters.");
    if (broker.length > 120)
      wrong("broker", "The broker is longer than 120 letters.");
    const kindText = plainName(cell("kind"));
    if (/property|real estate/.test(kindText))
      wrong("kind", "Property is added on its own page, not here.");
    const givenKind = !kindText
      ? null
      : /\b(etf|etfs|fund)\b/.test(kindText)
        ? "etf"
        : /\b(stock|stocks|share|shares|equity|equities)\b/.test(kindText)
          ? "stock"
          : null;
    if (kindText && !givenKind)
      wrong("kind", `“${cell("kind")}” isn't Stock or ETF.`);

    let holding: Holding | null = null;
    let isNew = false;
    const about = { ticker, name: givenName, market, currency, broker };
    const known = matching(existing, about);
    if (!ticker && !givenName) wrong("ticker", "Add its ticker or its name.");
    else if (known.length > 1)
      wrong(
        "broker",
        "You have more than one of these. Say which by its broker, market or currency.",
      );
    else if (known.length === 1) {
      [holding] = known;
    } else {
      const stock = ticker ? lookUp(listed, about) : null;
      if (Array.isArray(stock))
        wrong(
          "market",
          `${ticker} could be ${stock[0].name} (${stock[0].place}) or ${stock[1].name} (${stock[1].place}). Add its market or currency.`,
        );
      else if (stock) {
        if (!market)
          notes.push(
            `Read as ${stock.name} (${stock.place}), in ${stock.currency}.`,
          );
        market = stock.market;
        currency = stock.currency;
      } else {
        const own = market && marketCurrency(market);
        if (own && currency && own !== currency)
          wrong(
            "currency",
            `${MARKETS[market!]} trades in ${own}, not ${currency}.`,
          );
        else if (own) currency = own;
        if (!currency && !problems.some((p) => p.field === "currency"))
          wrong(
            "currency",
            ticker
              ? `${ticker} isn't in the stock list. Add its currency, like USD.`
              : "Add its currency, like USD.",
          );
        if (!market && currency) {
          market =
            currency === "USD" ? "us" : currency === "AED" ? "uae" : "other";
          notes.push(`Market from the currency: ${MARKETS[market]}.`);
        }
      }
      if (!Array.isArray(stock) && market && currency) {
        const joins = matching(fresh, { ...about, market, currency });
        if (joins.length > 1)
          wrong("broker", "Other rows have this with two brokers. Say which.");
        holding = joins[0] ?? null;
        if (!holding) {
          holding = {
            ...blankHolding(new Date(now)),
            id: idFor(
              `holding:${market}:${currency}:${plainTicker(ticker) || plainName(givenName)}:${plainName(broker)}`,
            ),
            kind: givenKind ?? stock?.kind ?? "stock",
            name: givenName || stock?.name || ticker,
            ticker,
            market,
            currency,
            broker,
          };
          fresh.push(holding);
        }
        isNew = true;
        if (!givenKind && !stock) notes.push("Kept as a stock.");
      }
    }
    if (holding) currency = holding.currency;

    const typedRate = cell("rate")
      ? parseDecimal(cell("rate"), PRICE_PLACES) || null
      : null;
    const fixed = fixedRate(currency);
    let rate = fixed ?? typedRate;
    if (cell("rate") && !typedRate)
      wrong("rate", `“${cell("rate")}” isn't a rate, like 4.02.`);
    else if (fixed && typedRate && Math.abs(typedRate / fixed - 1) > 0.01)
      wrong(
        "rate",
        `1 ${currency} is always ${fixed / 10 ** PRICE_PLACES} dirhams. Leave the rate empty.`,
      );
    else if (!rate && currency) {
      if (holding && !isNew) {
        rate = holding.rate;
        notes.push("No exchange rate given, so it's the last one you entered.");
      } else wrong("rate", `Add how many dirhams 1 ${currency} was that day.`);
    }

    if (type === "dividend") {
      if (!amount) wrong("amount", "Add the whole dividend, before tax.");
      if (cell("price") || cell("units"))
        notes.push("A dividend keeps only its amount and tax.");
    } else if (type) {
      if (!cell("units")) wrong("units", "Add how many units.");
      if (!cell("price") && amount && units) {
        if (fee)
          wrong(
            "price",
            "Add the price of one unit. The total may already include the fee.",
          );
        else {
          price = Math.round((amount / units) * 10 ** UNIT_PLACES);
          notes.push("Price worked out from the total.");
        }
      } else if (!cell("price")) wrong("price", "Add the price of one unit.");
      else if (amount && price && units) {
        const expected = (units / 10 ** UNIT_PLACES) * price;
        if (Math.abs(expected - amount) > fee + expected * 0.01)
          wrong(
            "amount",
            "The total isn't the units times the price. Check all three.",
          );
      }
    }

    const id = idFor(keys[index]);
    const entry: Entry | null =
      problems.length || !type || !date || !rate
        ? null
        : {
            id,
            type,
            date,
            units: type === "dividend" ? null : units,
            price: type === "dividend" ? null : price,
            amount: type === "dividend" ? amount : null,
            fee,
            rate,
            // Rows of one day keep the order they were pasted in.
            created: new Date(now + index).toISOString(),
          };
    const saved = !isNew && !!holding?.entries.some((e) => e.id === id);
    const twin =
      !saved &&
      !isNew &&
      entry &&
      holding?.entries.some(
        (e) =>
          e.type === entry.type &&
          e.date === entry.date &&
          e.units === entry.units &&
          e.price === entry.price &&
          e.amount === entry.amount,
      );
    const shown = type === "dividend" ? amount : price;
    return {
      key: keys[index],
      line: row.line,
      cells,
      problems,
      notes,
      twin: twin ? "Already recorded." : null,
      saved,
      title: holding?.name || givenName || ticker,
      what: [
        type ? ENTRY_TYPES[type] : "",
        units ? `${formatUnits(units)} units` : "",
        holding && isNew ? HOLDING_KINDS[holding.kind] : "",
        holding?.ticker ?? ticker,
        broker,
        holding && !isNew ? "adds to the one you have" : "",
      ].filter(Boolean),
      date,
      amount:
        shown !== null && isCurrency(currency)
          ? `${formatPrice(shown, currency)}${type === "dividend" ? "" : " each"}`
          : "",
      entry,
      holding,
      isNew,
    };
  });

  // Identical trades can both be real, so they're only pointed out.
  const seen = new Map<string, number>();
  for (const row of rows) {
    if (!row.entry) continue;
    const { type, date, units, price, amount } = row.entry;
    const key = [row.holding!.id, type, date, units, price, amount].join();
    if (seen.has(key)) row.notes.push(`The same as row ${seen.get(key)}.`);
    else seen.set(key, row.line);
  }

  // Sales have to fit what was held, counting only the rows going in.
  for (const { holding, isNew, entries } of groupEntries(rows, choices)) {
    const all = [...(isNew ? [] : holding.entries), ...entries];
    const problem = entriesProblem(all);
    if (!problem) continue;
    const { oversold } = positionOf(all);
    const sales = rows.filter(
      (r) =>
        r.holding?.id === holding.id &&
        r.entry?.type === "sell" &&
        isIncluded(r, choices),
    );
    const onDay = sales.filter((r) => r.date === oversold);
    for (const row of onDay.length ? onDay : sales)
      row.problems.push({ field: "units", text: problem });
  }
  markTotals(rows, layout.rows);
  return rows;
}

/** The rows going in, together with what each is of. */
export function groupEntries(
  rows: readonly HoldingRow[],
  choices: ReadonlyMap<string, boolean>,
): EntryGroup[] {
  const groups = new Map<string, EntryGroup>();
  for (const row of rows) {
    if (!row.entry || !row.holding || !isIncluded(row, choices)) continue;
    const group = groups.get(row.holding.id) ?? {
      holding: row.holding,
      isNew: row.isNew,
      entries: [],
    };
    group.entries.push(row.entry);
    groups.set(row.holding.id, group);
  }
  // A new one starts with the exchange rate of its latest record.
  for (const group of groups.values()) {
    if (!group.isNew) continue;
    const latest = group.entries.reduce((a, b) => (b.date > a.date ? b : a));
    group.holding = { ...group.holding, rate: latest.rate };
  }
  return [...groups.values()];
}
