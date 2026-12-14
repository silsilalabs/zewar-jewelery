// Gold arithmetic. Pure functions with no browser APIs, so tests can run them directly.
// Money is held in fils (1 AED = 100 fils) and weight in milligrams, both whole numbers.

export const TROY_OUNCE_GRAMS = 31.1034768;
/** The UAE dirham has been pegged to the US dollar at this rate since 1997. */
export const AED_PER_USD = 3.6725;

export type Karat = 24 | 22 | 21 | 18 | 14 | 9;
export const KARATS: readonly Karat[] = [24, 22, 21, 18, 14, 9];
/** The karats shown on the rates board, the ones UAE jewellers quote daily. */
export const BOARD_KARATS: readonly Karat[] = [24, 22, 21, 18];

/**
 * Gold content by karat, as hallmarked. 24K is sold as 999 fine, not pure, so
 * its value is 0.999 of the fine-gold spot price, like every other karat.
 */
export const PURITY: Record<Karat, number> = {
  24: 0.999,
  22: 0.916,
  21: 0.875,
  18: 0.75,
  14: 0.585,
  9: 0.375,
};

export function isKarat(value: unknown): value is Karat {
  return KARATS.includes(value as Karat);
}

/** Grams of fine (pure) gold in a weight of the given karat. */
export function fineGrams(weightMg: number, karat: Karat): number {
  return (weightMg / 1000) * PURITY[karat];
}

/** Fils per gram of a karat, from the fine-gold spot price in fils per gram. */
export function karatRate(spotFilsPerFineGram: number, karat: Karat): number {
  return Math.round(spotFilsPerFineGram * PURITY[karat]);
}

export function spotFromUsdPerOunce(usdPerOunce: number): number {
  return Math.round(((usdPerOunce * AED_PER_USD) / TROY_OUNCE_GRAMS) * 100);
}

export type Rates = {
  /** Fils per gram of fine gold, from the live spot price, or null when no live price has loaded. */
  spotFilsPerFineGram: number | null;
  /** Optional fils-per-gram rates by karat, entered by hand (a shop's board rate). Override spot. */
  manual: Partial<Record<Karat, number>>;
};

/** Fils per gram for a karat: the hand-entered rate when there is one, otherwise spot by purity. */
/** Fils per gram for a karat, or null when there is neither a live price nor a rate entered for it. */
export function rateFor(rates: Rates, karat: Karat): number | null {
  const manual = rates.manual[karat];
  if (manual && manual > 0) return manual;
  if (rates.spotFilsPerFineGram === null || rates.spotFilsPerFineGram <= 0)
    return null;
  return karatRate(rates.spotFilsPerFineGram, karat);
}

export type PieceType =
  | "ring"
  | "necklace"
  | "chain"
  | "bangle"
  | "bracelet"
  | "earrings"
  | "pendant"
  | "set"
  | "coin"
  | "bar"
  | "other";

export type Condition = "new" | "excellent" | "good" | "worn" | "damaged";
export type Status = "owned" | "sold" | "gifted";

export type Piece = {
  id: string;
  name: string;
  type: PieceType;
  karat: Karat;
  /** Gold weight in milligrams, stones excluded. */
  goldWeightMg: number;
  /** Total weight with stones, if it differs. */
  grossWeightMg: number | null;
  purchaseDate: string | null;
  purchasedFrom: string;
  /** Everything paid, in fils: gold, making charges and VAT together. */
  pricePaid: number;
  /** The making charge part of pricePaid, if known. Jewellers don't buy it back. */
  makingCharges: number | null;
  /** Hand estimate of stones or other non-gold value, in fils. */
  stonesValue: number | null;
  condition: Condition;
  status: Status;
  soldDate: string | null;
  /** What it sold for, in fils. */
  soldPrice: number | null;
  notes: string;
  tags: string[];
  photoIds: string[];
  created: string;
  updated: string;
};

/** What a piece is worth today: its gold at today's rate plus any stones estimate, or null with no rate for its karat. */
export function pieceValue(piece: Piece, rates: Rates): number | null {
  const rate = rateFor(rates, piece.karat);
  if (rate === null) return null;
  const gold = Math.round((piece.goldWeightMg / 1000) * rate);
  return gold + (piece.stonesValue ?? 0);
}

export type PieceValuation = {
  value: number;
  cost: number;
  gain: number;
  /** Gain as a share of cost, or null when nothing was paid (a gift). */
  gainRatio: number | null;
  fineGrams: number;
  /** The fine-gold rate (fils per gram) at which value equals cost, or null for gifts. */
  breakEvenSpot: number | null;
};

/** The piece's value against its cost, or null when there is no rate for its karat. */
export function valuePiece(piece: Piece, rates: Rates): PieceValuation | null {
  const value = pieceValue(piece, rates);
  if (value === null) return null;
  const cost = piece.pricePaid;
  const fine = fineGrams(piece.goldWeightMg, piece.karat);
  const stones = piece.stonesValue ?? 0;
  return {
    value,
    cost,
    gain: value - cost,
    gainRatio: cost > 0 ? (value - cost) / cost : null,
    fineGrams: fine,
    breakEvenSpot:
      cost > 0 && fine > 0
        ? Math.max(0, Math.round((cost - stones) / fine))
        : null,
  };
}

export type KaratTotal = {
  karat: Karat;
  weightMg: number;
  /** Worth of these pieces, or null when this karat has no rate. */
  value: number | null;
  count: number;
};

export type Portfolio = {
  /** Owned pieces, priced or not. */
  count: number;
  /** Owned pieces left out of the totals because their karat has no rate. */
  unpriced: number;
  /** Karats of those pieces, highest first. */
  missingKarats: Karat[];
  value: number;
  cost: number;
  gain: number;
  gainRatio: number | null;
  fineGrams: number;
  makingCharges: number;
  byKarat: KaratTotal[];
  /** Pieces sold: what they fetched against what they cost. */
  realized: { count: number; proceeds: number; cost: number; gain: number };
  breakEvenSpot: number | null;
};

/**
 * Totals across owned pieces; sold pieces count only toward realized gains, gifted ones toward neither.
 * Owned pieces whose karat has no rate are left out of value, cost and gain alike, and counted in unpriced.
 */
export function portfolio(pieces: readonly Piece[], rates: Rates): Portfolio {
  const owned = pieces.filter((piece) => piece.status === "owned");
  const byKarat = new Map<Karat, KaratTotal>();
  let value = 0;
  let cost = 0;
  let fine = 0;
  let making = 0;
  let stones = 0;
  let unpriced = 0;
  const missing = new Set<Karat>();
  for (const piece of owned) {
    const v = valuePiece(piece, rates);
    const total = byKarat.get(piece.karat) ?? {
      karat: piece.karat,
      weightMg: 0,
      value: v ? 0 : null,
      count: 0,
    };
    total.weightMg += piece.goldWeightMg;
    total.count += 1;
    byKarat.set(piece.karat, total);
    if (!v) {
      unpriced += 1;
      missing.add(piece.karat);
      continue;
    }
    total.value = (total.value ?? 0) + v.value;
    value += v.value;
    cost += v.cost;
    fine += v.fineGrams;
    making += piece.makingCharges ?? 0;
    stones += piece.stonesValue ?? 0;
  }
  const sold = pieces.filter((piece) => piece.status === "sold");
  const proceeds = sold.reduce((sum, piece) => sum + (piece.soldPrice ?? 0), 0);
  const soldCost = sold.reduce((sum, piece) => sum + piece.pricePaid, 0);
  return {
    count: owned.length,
    unpriced,
    missingKarats: [...missing].sort((a, b) => b - a),
    value,
    cost,
    gain: value - cost,
    gainRatio: cost > 0 ? (value - cost) / cost : null,
    fineGrams: fine,
    makingCharges: making,
    byKarat: [...byKarat.values()].sort((a, b) => b.karat - a.karat),
    realized: {
      count: sold.length,
      proceeds,
      cost: soldCost,
      gain: proceeds - soldCost,
    },
    breakEvenSpot:
      cost > 0 && fine > 0
        ? Math.max(0, Math.round((cost - stones) / fine))
        : null,
  };
}

/** Parses "12.345" grams into milligrams. Returns null for anything that isn't a positive weight. */
export function parseGrams(text: string): number | null {
  const clean = text.trim().replace(/,/g, "");
  if (!/^\d+(\.\d{0,3})?$/.test(clean)) return null;
  const mg = Math.round(Number(clean) * 1000);
  return mg > 0 ? mg : null;
}

/** Parses "1,250.50" dirhams into fils. Empty text is null; zero is allowed (a gift). */
export function parseMoney(text: string): number | null {
  const clean = text.trim().replace(/,/g, "");
  if (!clean) return null;
  if (!/^\d+(\.\d{0,2})?$/.test(clean)) return null;
  return Math.round(Number(clean) * 100);
}

export function formatGrams(mg: number): string {
  return `${(mg / 1000).toLocaleString("en-AE", { maximumFractionDigits: 3 })} g`;
}

export function formatMoney(fils: number, currency = "AED"): string {
  return (fils / 100).toLocaleString("en-AE", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function formatPercent(ratio: number): string {
  return ratio.toLocaleString("en-AE", {
    style: "percent",
    maximumFractionDigits: 1,
    signDisplay: "exceptZero",
  });
}
