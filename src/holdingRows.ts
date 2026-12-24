// Converts between a Holding in the app and rows of public.zewar_holdings and
// public.zewar_holding_entries. Pure, so tests run it directly.
import type { Entry, Holding } from "./holdings.ts";
import { normalizeHolding } from "./holdings.ts";

export type EntryRow = {
  id: string;
  holding_id: string;
  type: string;
  entry_date: string;
  units_e8: number | null;
  price_e6: number | null;
  amount_e6: number | null;
  fee_e6: number;
  rate_e6: number;
  created_at: string;
};

export type HoldingRow = {
  id: string;
  kind: string;
  name: string;
  ticker: string;
  market: string;
  currency: string;
  broker: string;
  price_e6: number | null;
  price_at: string | null;
  price_source: string;
  rate_e6: number;
  notes: string;
  property_use: string | null;
  include_in_sifr?: boolean;
};

/** What reading a holding returns: its columns, with its entries inside. */
export type StoredHolding = HoldingRow & {
  created_at: string;
  updated_at: string;
  entries: EntryRow[];
};

/** The columns to write. The owner is set by the database from the signed-in user. */
export function holdingToRow(holding: Holding): HoldingRow {
  return {
    id: holding.id,
    kind: holding.kind,
    name: holding.name.trim().slice(0, 120),
    ticker: holding.ticker.slice(0, 20),
    market: holding.market,
    currency: holding.currency,
    broker: holding.broker.slice(0, 120),
    price_e6: holding.price,
    price_at: holding.priceAt,
    price_source: holding.priceSource,
    rate_e6: holding.rate,
    notes: holding.notes.slice(0, 4000),
    property_use: holding.use,
    include_in_sifr: holding.includeInSifr,
  };
}

export function entryToRow(holdingId: string, entry: Entry): EntryRow {
  return {
    id: entry.id,
    holding_id: holdingId,
    type: entry.type,
    entry_date: entry.date,
    units_e8: entry.units,
    price_e6: entry.price,
    amount_e6: entry.amount,
    fee_e6: entry.fee,
    rate_e6: entry.rate,
    created_at: entry.created,
  };
}

export function rowToHolding(row: StoredHolding): Holding | null {
  return normalizeHolding({
    id: row.id,
    kind: row.kind,
    name: row.name,
    ticker: row.ticker,
    market: row.market,
    currency: row.currency,
    broker: row.broker,
    price: row.price_e6,
    priceAt: row.price_at,
    priceSource: row.price_source,
    rate: row.rate_e6,
    notes: row.notes,
    use: row.property_use,
    includeInSifr: row.include_in_sifr,
    created: row.created_at,
    updated: row.updated_at,
    entries: row.entries.map((entry) => ({
      id: entry.id,
      type: entry.type,
      date: entry.entry_date,
      units: entry.units_e8,
      price: entry.price_e6,
      amount: entry.amount_e6,
      fee: entry.fee_e6,
      rate: entry.rate_e6,
      created: entry.created_at,
    })),
  });
}
