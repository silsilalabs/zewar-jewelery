// Precious-metal arithmetic. Pure functions with no browser APIs, so tests can run them directly.
// Money is held in fils (1 AED = 100 fils) and weight in milligrams, both whole numbers.
// Purity is fineness in parts per thousand: 22K gold is 916, sterling silver 925.

import type { PieceIconId } from "./pieceIcons.ts";

export const TROY_OUNCE_GRAMS = 31.1034768;
/** The UAE dirham has been pegged to the US dollar at this rate since 1997. */
export const AED_PER_USD = 3.6725;

export type Metal = "gold" | "silver" | "platinum" | "palladium";
export const METALS: readonly Metal[] = [
  "gold",
  "silver",
  "platinum",
  "palladium",
];
export const METAL_NAMES: Record<Metal, string> = {
  gold: "Gold",
  silver: "Silver",
  platinum: "Platinum",
  palladium: "Palladium",
};

export type Standard = {
  fineness: number;
  /** How the purity is usually written: "22K", "925 sterling". */
  label: string;
  /** Shown on the rates board; the purities UAE shops quote. */
  board?: boolean;
};

/**
 * Hallmarked purities by metal. 24K gold is sold as 999 fine, not pure, so its value
 * is 0.999 of the fine-metal price, like every other purity.
 */
export const STANDARDS: Record<Metal, readonly Standard[]> = {
  gold: [
    { fineness: 999, label: "24K", board: true },
    { fineness: 916, label: "22K", board: true },
    { fineness: 875, label: "21K", board: true },
    { fineness: 750, label: "18K", board: true },
    { fineness: 585, label: "14K" },
    { fineness: 375, label: "9K" },
  ],
  silver: [
    { fineness: 999, label: "999 fine", board: true },
    { fineness: 958, label: "958 Britannia" },
    { fineness: 925, label: "925 sterling", board: true },
    { fineness: 900, label: "900 coin" },
    { fineness: 800, label: "800" },
  ],
  platinum: [
    { fineness: 999, label: "999 fine", board: true },
    { fineness: 950, label: "950", board: true },
    { fineness: 900, label: "900" },
    { fineness: 850, label: "850" },
  ],
  palladium: [
    { fineness: 999, label: "999 fine", board: true },
    { fineness: 950, label: "950", board: true },
    { fineness: 500, label: "500" },
  ],
};

/** Gold fineness by karat, for older records and imports that name a karat. */
export const KARAT_FINENESS: Record<number, number> = {
  24: 999,
  22: 916,
  21: 875,
  18: 750,
  14: 585,
  9: 375,
};

export function isMetal(value: unknown): value is Metal {
  return METALS.includes(value as Metal);
}

export function isStandard(metal: Metal, fineness: unknown): boolean {
  return STANDARDS[metal].some((s) => s.fineness === fineness);
}

/** "22K", "925 sterling". */
export function purityLabel(metal: Metal, fineness: number): string {
  return (
    STANDARDS[metal].find((s) => s.fineness === fineness)?.label ??
    String(fineness)
  );
}

/** "22K gold", "925 sterling silver". */
export function standardName(metal: Metal, fineness: number): string {
  return `${purityLabel(metal, fineness)} ${METAL_NAMES[metal].toLowerCase()}`;
}

/** Grams of fine (pure) metal in a weight of the given fineness. */
export function fineGrams(weightMg: number, fineness: number): number {
  return (weightMg / 1000) * (fineness / 1000);
}

/** Fils per gram at a fineness, from the fine-metal price in fils per gram. */
export function purityRate(filsPerFineGram: number, fineness: number): number {
  return Math.round((filsPerFineGram * fineness) / 1000);
}

export function filsPerGramFromUsdPerOunce(usdPerOunce: number): number {
  return Math.round(((usdPerOunce * AED_PER_USD) / TROY_OUNCE_GRAMS) * 100);
}

export type Rates = {
  /** Fils per gram of fine metal from the live price, for each metal that has one. */
  spot: Partial<Record<Metal, number>>;
  /** Fils-per-gram rates entered by hand (a shop's board rate), keyed by rateKey. Override spot. */
  manual: Record<string, number>;
};

export function rateKey(metal: Metal, fineness: number): string {
  return `${metal}-${fineness}`;
}

/** Fils per gram for a metal and purity, or null when there is neither a live price nor an entered rate. */
export function rateFor(
  rates: Rates,
  metal: Metal,
  fineness: number,
): number | null {
  const manual = rates.manual[rateKey(metal, fineness)];
  if (manual && manual > 0) return manual;
  const spot = rates.spot[metal];
  if (!spot || spot <= 0) return null;
  return purityRate(spot, fineness);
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
  metal: Metal;
  /** Purity in parts per thousand, one of STANDARDS[metal]. */
  fineness: number;
  /** Metal weight in milligrams, stones excluded. */
  weightMg: number;
  /** Total weight with stones, if it differs. */
  grossWeightMg: number | null;
  purchaseDate: string | null;
  purchasedFrom: string;
  /** Everything paid, in fils: metal, making charges or premium, and VAT together. */
  pricePaid: number;
  /** The making charge (or a coin's premium) part of pricePaid, if known. Not bought back. */
  makingCharges: number | null;
  /** Hand estimate of stones or other non-metal value, in fils. */
  stonesValue: number | null;
  /** Coins and bars: who made it, such as a mint or refiner. */
  mint: string;
  /** Coins and bars: the serial number stamped on it or on its card. */
  serial: string;
  /** Jewellery kept as savings rather than worn. Zakat counts it even when worn jewellery is left out. */
  heldAsSavings: boolean;
  /** Whether a connected Sifr counts it in the totals Zewar sends. Off keeps it in Zewar only. */
  includeInSifr: boolean;
  condition: Condition;
  status: Status;
  soldDate: string | null;
  /** What it sold for, in fils. */
  soldPrice: number | null;
  notes: string;
  tags: string[];
  photoIds: string[];
  /** The shape shown when there's no photo, or null for the usual one for its type. */
  icon: PieceIconId | null;
  created: string;
  updated: string;
};

export function isBullion(piece: Pick<Piece, "type">): boolean {
  return piece.type === "coin" || piece.type === "bar";
}

/** What a piece is worth today: its metal at today's rate plus any stones estimate, or null with no rate. */
export function pieceValue(piece: Piece, rates: Rates): number | null {
  const rate = rateFor(rates, piece.metal, piece.fineness);
  if (rate === null) return null;
  const metal = Math.round((piece.weightMg / 1000) * rate);
  return metal + (piece.stonesValue ?? 0);
}

export type PieceValuation = {
  value: number;
  cost: number;
  gain: number;
  /** Gain as a share of cost, or null when nothing was paid (a gift). */
  gainRatio: number | null;
  fineGrams: number;
  /** The fine-metal rate (fils per gram) at which value equals cost, or null for gifts. */
  breakEvenSpot: number | null;
};

/** The piece's value against its cost, or null when there is no rate for its metal and purity. */
export function valuePiece(piece: Piece, rates: Rates): PieceValuation | null {
  const value = pieceValue(piece, rates);
  if (value === null) return null;
  const cost = piece.pricePaid;
  const fine = fineGrams(piece.weightMg, piece.fineness);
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

export type StandardTotal = {
  metal: Metal;
  fineness: number;
  weightMg: number;
  /** Worth of these pieces, or null when this purity has no rate. */
  value: number | null;
  count: number;
};

export type MetalTotal = {
  metal: Metal;
  count: number;
  fineGrams: number;
  /** Worth of the priced pieces of this metal. */
  value: number;
  /** Pieces of this metal with no rate. */
  unpriced: number;
};

export type Portfolio = {
  /** Owned pieces, priced or not. */
  count: number;
  /** Owned pieces left out of the totals because their purity has no rate. */
  unpriced: number;
  /** Names of the purities with no rate, such as "18K gold". */
  missing: string[];
  value: number;
  cost: number;
  gain: number;
  gainRatio: number | null;
  /** Fine grams across priced pieces of every metal. */
  fineGrams: number;
  makingCharges: number;
  byMetal: MetalTotal[];
  byStandard: StandardTotal[];
  /** Pieces sold: what they fetched against what they cost. */
  realized: { count: number; proceeds: number; cost: number; gain: number };
  /** Break-even fine-metal rate, only when every priced piece is one metal. */
  breakEven: { metal: Metal; filsPerFineGram: number } | null;
};

/**
 * Totals across owned pieces; sold pieces count only toward realized gains, gifted ones toward neither.
 * Owned pieces with no rate are left out of value, cost and gain alike, and counted in unpriced.
 */
export function portfolio(pieces: readonly Piece[], rates: Rates): Portfolio {
  const owned = pieces.filter((piece) => piece.status === "owned");
  const byStandard = new Map<string, StandardTotal>();
  const byMetal = new Map<Metal, MetalTotal>();
  const missing = new Set<string>();
  let value = 0;
  let cost = 0;
  let fine = 0;
  let making = 0;
  let stones = 0;
  let unpriced = 0;
  for (const piece of owned) {
    const v = valuePiece(piece, rates);
    const key = rateKey(piece.metal, piece.fineness);
    const standard = byStandard.get(key) ?? {
      metal: piece.metal,
      fineness: piece.fineness,
      weightMg: 0,
      value: v ? 0 : null,
      count: 0,
    };
    standard.weightMg += piece.weightMg;
    standard.count += 1;
    byStandard.set(key, standard);
    const metal = byMetal.get(piece.metal) ?? {
      metal: piece.metal,
      count: 0,
      fineGrams: 0,
      value: 0,
      unpriced: 0,
    };
    metal.count += 1;
    metal.fineGrams += fineGrams(piece.weightMg, piece.fineness);
    byMetal.set(piece.metal, metal);
    if (!v) {
      unpriced += 1;
      metal.unpriced += 1;
      missing.add(standardName(piece.metal, piece.fineness));
      continue;
    }
    standard.value = (standard.value ?? 0) + v.value;
    metal.value += v.value;
    value += v.value;
    cost += v.cost;
    fine += v.fineGrams;
    making += piece.makingCharges ?? 0;
    stones += piece.stonesValue ?? 0;
  }
  const sold = pieces.filter((piece) => piece.status === "sold");
  const proceeds = sold.reduce((sum, piece) => sum + (piece.soldPrice ?? 0), 0);
  const soldCost = sold.reduce((sum, piece) => sum + piece.pricePaid, 0);
  const pricedMetals = [...byMetal.values()].filter(
    (m) => m.count > m.unpriced,
  );
  const order = (m: Metal) => METALS.indexOf(m);
  return {
    count: owned.length,
    unpriced,
    missing: [...missing],
    value,
    cost,
    gain: value - cost,
    gainRatio: cost > 0 ? (value - cost) / cost : null,
    fineGrams: fine,
    makingCharges: making,
    byMetal: [...byMetal.values()].sort(
      (a, b) => order(a.metal) - order(b.metal),
    ),
    byStandard: [...byStandard.values()].sort(
      (a, b) => order(a.metal) - order(b.metal) || b.fineness - a.fineness,
    ),
    realized: {
      count: sold.length,
      proceeds,
      cost: soldCost,
      gain: proceeds - soldCost,
    },
    breakEven:
      pricedMetals.length === 1 && cost > 0 && fine > 0
        ? {
            metal: pricedMetals[0].metal,
            filsPerFineGram: Math.max(0, Math.round((cost - stones) / fine)),
          }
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

// Making a formatter costs far more than using one, and a list uses each many times.
const GRAMS = new Intl.NumberFormat("en-AE", { maximumFractionDigits: 3 });
const PERCENT = new Intl.NumberFormat("en-AE", {
  style: "percent",
  maximumFractionDigits: 1,
  signDisplay: "exceptZero",
});

export function formatGrams(mg: number): string {
  return `${GRAMS.format(mg / 1000)} g`;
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
  return PERCENT.format(ratio);
}
