// What Zewar tells a connected Sifr about investments and property (docs/sifr-link.md).
// supabase/functions/sifr runs this, so deploy that function again after changing it.
import { valueHolding } from "./holdings.ts";
import type { Holding, HoldingKind } from "./holdings.ts";
import { rowToHolding } from "./holdingRows.ts";
import type { StoredHolding } from "./holdingRows.ts";

export type Sharing = {
  jewellery: boolean;
  investments: boolean;
  property: boolean;
};

/** One investment still held. Money is in AED fils. */
export type SharedInvestment = {
  /** Stays the same for as long as the holding is in Zewar. */
  id: string;
  kind: HoldingKind;
  name: string;
  /** What it's worth, or null while it has no price. */
  valueFils: number | null;
  /** What was paid for the units still held. */
  costFils: number;
  /** When the price was set or fetched. */
  priceAt: string | null;
};

/** The kinds of holding a link shares. */
export function sharedKinds(sharing: Sharing): HoldingKind[] {
  return [
    ...(sharing.investments ? (["stock", "etf"] as const) : []),
    ...(sharing.property ? (["property"] as const) : []),
  ];
}

/**
 * The holdings still owned, with no ticker, broker, notes, dates of purchase, sales or
 * income. Throws when a row can't be read: leaving it out would look to Sifr like a sale.
 */
export function sharedInvestments(
  rows: readonly StoredHolding[],
): SharedInvestment[] {
  const holdings = rows.map((row): Holding => {
    const holding = rowToHolding(row);
    if (!holding) throw new Error("A holding couldn't be read.");
    return holding;
  });
  return holdings.flatMap((holding) => {
    const { units, value, cost } = valueHolding(holding);
    if (units === 0) return [];
    return {
      id: holding.id,
      kind: holding.kind,
      name: holding.name,
      valueFils: value,
      costFils: cost,
      priceAt: holding.priceAt,
    };
  });
}
