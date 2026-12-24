// Stocks, ETFs and property: what was bought, sold and paid out, and the profit. Pure
// functions with no browser APIs, tested in test/holdings.test.mjs.
// Units are whole hundred-millionths, and prices, amounts, fees and exchange rates whole
// millionths, so fractional shares and small share prices stay exact. Results are in fils.
import { AED_PER_USD } from "./metals.ts";

export const UNIT_PLACES = 8;
export const PRICE_PLACES = 6;
const UNITS = 10 ** UNIT_PLACES;
const MICROS = 10 ** PRICE_PLACES;

export type HoldingKind = "stock" | "etf" | "property";
export const HOLDING_KINDS: Record<HoldingKind, string> = {
  stock: "Stock",
  etf: "ETF",
  property: "Property",
};
export const HOLDING_KINDS_PLURAL: Record<HoldingKind, string> = {
  stock: "Stocks",
  etf: "ETFs",
  property: "Property",
};

/** What a property is kept for. Zakat treats each differently. */
export type PropertyUse = "home" | "rent" | "resale";
export const PROPERTY_USES: Record<PropertyUse, string> = {
  home: "To live in or keep",
  rent: "To rent out",
  resale: "To sell on",
};

/** A property is always one whole unit. */
export const ONE_UNIT = UNITS;

export type Market = "us" | "uae" | "other";
export const MARKETS: Record<Market, string> = {
  us: "United States",
  uae: "UAE (Dubai or Abu Dhabi)",
  other: "Somewhere else",
};

/** Dirhams per unit of a currency, in millionths, where the rate never moves. */
const FIXED_RATES: Record<string, number> = {
  AED: MICROS,
  USD: Math.round(AED_PER_USD * MICROS),
};

export function fixedRate(currency: string): number | null {
  return Object.hasOwn(FIXED_RATES, currency) ? FIXED_RATES[currency] : null;
}

/** The currency a market trades in, or null when the person has to say. */
export function marketCurrency(market: Market): string | null {
  return market === "us" ? "USD" : market === "uae" ? "AED" : null;
}

export type EntryType = "buy" | "cost" | "sell" | "dividend";
export const ENTRY_TYPES: Record<EntryType, string> = {
  buy: "Bought",
  cost: "Cost",
  sell: "Sold",
  dividend: "Dividend",
};

/** An entry's name for its kind: money a property pays out is rent. */
export function entryName(kind: HoldingKind, type: EntryType): string {
  return kind === "property" && type === "dividend"
    ? "Rent"
    : ENTRY_TYPES[type];
}

/** Whether an entry is one amount, rather than units at a price. */
const isAmount = (type: EntryType) => type === "dividend" || type === "cost";

export type Entry = {
  id: string;
  type: EntryType;
  /** YYYY-MM-DD */
  date: string;
  /** Buys and sales only. */
  units: number | null;
  /** The price of one unit. Buys and sales only. */
  price: number | null;
  /** The whole payment before tax. Dividends, rent and costs only. */
  amount: number | null;
  /** Fees, or tax taken off a dividend. */
  fee: number;
  /** Dirhams per unit of the holding's currency on that day. */
  rate: number;
  created: string;
};

export type PriceSource = "typed" | "twelvedata";

export type Holding = {
  id: string;
  kind: HoldingKind;
  name: string;
  ticker: string;
  market: Market;
  /** ISO code, such as USD. */
  currency: string;
  broker: string;
  /** The latest price of one unit, in the holding's currency. */
  price: number | null;
  priceAt: string | null;
  /** Typed in, or filled in by Twelve Data. */
  priceSource: PriceSource;
  /** Dirhams per unit of the currency today. */
  rate: number;
  notes: string;
  /** Property only. */
  use: PropertyUse | null;
  /** Whether a connected Sifr may see it, once its kind is shared. */
  includeInSifr: boolean;
  entries: Entry[];
  created: string;
  updated: string;
};

/** Fils for a number of currency units at a rate in millionths. */
function fils(amount: number, rate: number): number {
  return Math.round((amount * rate * 100) / MICROS);
}

/** What an entry cost or brought in, in fils, with its fee counted. */
export function entryFils(entry: Entry): number {
  const gross = isAmount(entry.type)
    ? (entry.amount ?? 0) / MICROS
    : ((entry.units ?? 0) / UNITS) * ((entry.price ?? 0) / MICROS);
  const fee = entry.fee / MICROS;
  return fils(
    entry.type === "buy" || entry.type === "cost" ? gross + fee : gross - fee,
    entry.rate,
  );
}

const TYPE_ORDER: Record<EntryType, number> = {
  buy: 0,
  cost: 1,
  sell: 2,
  dividend: 3,
};

/** Oldest first. On one day buys come before sales, so a same-day sale has units to sell. */
export function inOrder(entries: readonly Entry[]): Entry[] {
  return [...entries].sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      TYPE_ORDER[a.type] - TYPE_ORDER[b.type] ||
      a.created.localeCompare(b.created),
  );
}

export type Position = {
  /** Units still held. */
  units: number;
  /** Fils paid for the units still held, at their average cost. */
  cost: number;
  /** Whether anything was ever bought or sold. Shares can be free, so the amounts can't say. */
  hasBought: boolean;
  hasSold: boolean;
  /** Fils paid for everything ever bought, with costs since. */
  bought: number;
  /** Fils received for sales, after fees, and what those units had cost. */
  proceeds: number;
  soldCost: number;
  /** Fils of dividends, after tax. */
  income: number;
  /** The day a sale was for more units than were held, or null. */
  oversold: string | null;
};

/** Works through the entries in date order, keeping one average cost for all units held. */
export function positionOf(entries: readonly Entry[]): Position {
  const p: Position = {
    units: 0,
    cost: 0,
    hasBought: false,
    hasSold: false,
    bought: 0,
    proceeds: 0,
    soldCost: 0,
    income: 0,
    oversold: null,
  };
  for (const entry of inOrder(entries)) {
    const amount = entryFils(entry);
    if (entry.type === "dividend") {
      p.income += amount;
      continue;
    }
    if (entry.type === "cost") {
      p.bought += amount;
      // One that comes in after the sale counts against the sale.
      if (p.hasSold && p.units === 0) p.soldCost += amount;
      else p.cost += amount;
      continue;
    }
    const units = entry.units ?? 0;
    if (entry.type === "buy") {
      p.hasBought = true;
      p.units += units;
      p.cost += amount;
      p.bought += amount;
      continue;
    }
    p.hasSold = true;
    if (units > p.units) p.oversold ??= entry.date;
    const part =
      units >= p.units ? p.cost : Math.round(p.cost * (units / p.units));
    p.units = Math.max(0, p.units - units);
    p.cost -= part;
    p.soldCost += part;
    p.proceeds += amount;
  }
  return p;
}

export type HoldingValue = Position & {
  /** Fils the units held are worth, or null when there are some but no price. */
  value: number | null;
  /** Value against the cost of the units held. */
  gain: number | null;
  gainRatio: number | null;
  /** Fils made or lost on units sold. */
  realized: number;
  /** Gain, sales and income together, or null without a price. */
  profit: number | null;
  /** Profit as a share of everything ever paid. */
  profitRatio: number | null;
};

export function valueHolding(holding: Holding): HoldingValue {
  const p = positionOf(holding.entries);
  const value =
    p.units === 0
      ? 0
      : holding.price === null
        ? null
        : fils((p.units / UNITS) * (holding.price / MICROS), holding.rate);
  const gain = value === null ? null : value - p.cost;
  const realized = p.proceeds - p.soldCost;
  const profit = gain === null ? null : gain + realized + p.income;
  return {
    ...p,
    value,
    gain,
    gainRatio: gain !== null && p.cost > 0 ? gain / p.cost : null,
    realized,
    profit,
    profitRatio: profit !== null && p.bought > 0 ? profit / p.bought : null,
  };
}

export type KindTotal = {
  kind: HoldingKind;
  /** Holdings with units, priced or not. */
  count: number;
  unpriced: number;
  value: number;
  cost: number;
};

export type HoldingTotals = {
  count: number;
  /** Holdings left out of value and cost because they have no price. */
  unpriced: number;
  value: number;
  cost: number;
  /** Made or lost on sales, and dividends, including from holdings since sold. */
  realized: number;
  income: number;
  /** Whether some of the income is rent. */
  rents: boolean;
  byKind: KindTotal[];
};

export function holdingTotals(holdings: readonly Holding[]): HoldingTotals {
  const byKind = new Map<HoldingKind, KindTotal>();
  let realized = 0;
  let income = 0;
  let rents = false;
  for (const holding of holdings) {
    const v = valueHolding(holding);
    realized += v.realized;
    income += v.income;
    if (holding.kind === "property" && v.income > 0) rents = true;
    if (v.units === 0) continue;
    const total = byKind.get(holding.kind) ?? {
      kind: holding.kind,
      count: 0,
      unpriced: 0,
      value: 0,
      cost: 0,
    };
    total.count += 1;
    if (v.value === null) total.unpriced += 1;
    else {
      total.value += v.value;
      total.cost += v.cost;
    }
    byKind.set(holding.kind, total);
  }
  const kinds = (Object.keys(HOLDING_KINDS) as HoldingKind[]).flatMap(
    (kind) => byKind.get(kind) ?? [],
  );
  const sum = (key: "count" | "unpriced" | "value" | "cost") =>
    kinds.reduce((all, k) => all + k[key], 0);
  return {
    count: sum("count"),
    unpriced: sum("unpriced"),
    value: sum("value"),
    cost: sum("cost"),
    realized,
    income,
    rents,
    byKind: kinds,
  };
}

/** Parses "1,250.5" into whole units of 10^-places. Null for anything else, or too large. */
export function parseDecimal(text: string, places: number): number | null {
  const match = /^(\d*)(?:\.(\d*))?$/.exec(text.trim().replace(/,/g, ""));
  if (!match || (!match[1] && !match[2])) return null;
  const decimals = (match[2] ?? "").replace(/0+$/, "");
  if (decimals.length > places) return null;
  const value = Number((match[1] || "0") + decimals.padEnd(places, "0"));
  return Number.isSafeInteger(value) ? value : null;
}

/** The plain text of a stored number, for a form box: 1250500000 at 8 places is "12.505". */
export function decimalText(value: number, places: number): string {
  const digits = String(value).padStart(places + 1, "0");
  const decimals = digits.slice(-places).replace(/0+$/, "");
  return digits.slice(0, -places) + (decimals ? `.${decimals}` : "");
}

export function formatUnits(units: number): string {
  return (units / UNITS).toLocaleString("en-AE", {
    maximumFractionDigits: UNIT_PLACES,
  });
}

/** A price or amount in its own currency, with the extra decimals a share price can have. */
export function formatPrice(value: number, currency: string): string {
  return (value / MICROS).toLocaleString("en-AE", {
    style: "currency",
    currency,
    currencyDisplay: "code",
    minimumFractionDigits: 2,
    maximumFractionDigits: PRICE_PLACES,
  });
}

export function blankHolding(now: Date): Holding {
  const stamp = now.toISOString();
  return {
    id: crypto.randomUUID(),
    kind: "stock",
    name: "",
    ticker: "",
    market: "us",
    currency: "USD",
    broker: "",
    price: null,
    priceAt: null,
    priceSource: "typed",
    rate: FIXED_RATES.USD,
    notes: "",
    use: null,
    includeInSifr: true,
    entries: [],
    created: stamp,
    updated: stamp,
  };
}

const ID = /^[A-Za-z0-9_-]{1,64}$/;

function text(value: unknown, max: number): string {
  return typeof value === "string" ? value.slice(0, max) : "";
}

function whole(value: unknown): number | null {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0
    ? value
    : null;
}

function stamp(value: unknown): string | null {
  return typeof value === "string" && !Number.isNaN(Date.parse(value))
    ? value
    : null;
}

export function normalizeEntry(raw: unknown): Entry | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const id = text(r.id, 65);
  const date = text(r.date, 11);
  const rate = whole(r.rate);
  if (
    !ID.test(id) ||
    !Object.hasOwn(ENTRY_TYPES, String(r.type)) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    Number.isNaN(Date.parse(date)) ||
    !rate
  )
    return null;
  const type = r.type as EntryType;
  const paid = isAmount(type);
  const units = paid ? null : whole(r.units);
  const price = paid ? null : whole(r.price);
  const amount = paid ? whole(r.amount) : null;
  if (paid ? amount === null : !units || price === null) return null;
  return {
    id,
    type,
    date,
    units,
    price,
    amount,
    fee: whole(r.fee) ?? 0,
    rate,
    created: stamp(r.created) ?? new Date(0).toISOString(),
  };
}

/**
 * Checks a stored or imported holding. Null when it lacks what a valuation needs, or when
 * any entry is unreadable: leaving one out would show a wrong profit.
 */
export function normalizeHolding(raw: unknown): Holding | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const id = text(r.id, 65);
  const currency = text(r.currency, 4);
  const rate = fixedRate(currency) ?? whole(r.rate);
  if (
    !ID.test(id) ||
    !Object.hasOwn(HOLDING_KINDS, String(r.kind)) ||
    !/^[A-Z]{3}$/.test(currency) ||
    !rate ||
    !Array.isArray(r.entries)
  )
    return null;
  const entries = r.entries.map(normalizeEntry);
  if (entries.includes(null)) return null;
  const price = whole(r.price);
  const priceAt = stamp(r.priceAt);
  const created = stamp(r.created) ?? new Date(0).toISOString();
  return {
    id,
    kind: r.kind as HoldingKind,
    name: text(r.name, 120).trim() || "Untitled investment",
    ticker: text(r.ticker, 20),
    market: Object.hasOwn(MARKETS, String(r.market))
      ? (r.market as Market)
      : "other",
    currency,
    broker: text(r.broker, 120),
    price: priceAt ? price : null,
    priceAt: price === null ? null : priceAt,
    priceSource: r.priceSource === "twelvedata" ? "twelvedata" : "typed",
    rate,
    notes: text(r.notes, 4000),
    use:
      r.kind !== "property"
        ? null
        : Object.hasOwn(PROPERTY_USES, String(r.use))
          ? (r.use as PropertyUse)
          : "home",
    includeInSifr: r.includeInSifr !== false,
    entries: inOrder(entries as Entry[]),
    created,
    updated: stamp(r.updated) ?? created,
  };
}

/** Why these entries can't stand together, in plain words, or null when they can. */
export function entriesProblem(entries: readonly Entry[]): string | null {
  const { oversold } = positionOf(entries);
  return oversold
    ? `The sale on ${oversold} is for more units than you held that day.`
    : null;
}

/**
 * The records that can be added to a property: it's bought and sold once, whole, and money
 * put in between is a cost.
 */
export function propertyEntryTypes(others: readonly Entry[]): EntryType[] {
  const bought = others.some((e) => e.type === "buy");
  const sold = others.some((e) => e.type === "sell");
  if (!bought) return ["buy"];
  return sold ? ["cost", "dividend"] : ["cost", "dividend", "sell"];
}

export function matchesHolding(holding: Holding, query: string): boolean {
  const q = query.trim().toLowerCase();
  return [
    holding.name,
    holding.ticker,
    holding.broker,
    HOLDING_KINDS[holding.kind],
    MARKETS[holding.market],
    holding.currency,
  ]
    .join(" ")
    .toLowerCase()
    .includes(q);
}
