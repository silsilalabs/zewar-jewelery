// Zakat estimate on gold and silver. Pure functions, tested in test/zakat.test.mjs.
// This is arithmetic, not a ruling: scholars differ on the nisab standard and on
// jewellery that is worn, so both are choices the person makes.

import { fineGrams, isBullion, rateFor } from "./metals.ts";
import type { Metal, Piece, Rates } from "./metals.ts";

/** Grams of fine metal in the nisab for each standard. */
export const NISAB_GRAMS = { gold: 85, silver: 595 } as const;
export const ZAKAT_RATE = 0.025;

export type NisabStandard = keyof typeof NISAB_GRAMS;

export type ZakatSettings = {
  /** Which metal sets the nisab threshold. */
  nisab: NisabStandard;
  /** Count jewellery that is worn, as well as coins, bars and jewellery kept as savings. */
  includeJewellery: boolean;
};

export const DEFAULT_ZAKAT_SETTINGS: ZakatSettings = {
  nisab: "gold",
  includeJewellery: true,
};

export function readZakatSettings(raw: unknown): ZakatSettings {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<
    string,
    unknown
  >;
  return {
    nisab:
      r.nisab === "gold" || r.nisab === "silver"
        ? r.nisab
        : DEFAULT_ZAKAT_SETTINGS.nisab,
    includeJewellery:
      typeof r.includeJewellery === "boolean"
        ? r.includeJewellery
        : DEFAULT_ZAKAT_SETTINGS.includeJewellery,
  };
}

const ZAKAT_METALS: readonly Metal[] = ["gold", "silver"];

export type ZakatLine = {
  metal: "gold" | "silver";
  count: number;
  fineGrams: number;
  /** Fils, at today's rate for each piece's purity, stones left out. */
  value: number;
};

export type ZakatEstimate = {
  settings: ZakatSettings;
  lines: ZakatLine[];
  /** Fils of gold and silver counted. */
  total: number;
  /** Fils: the nisab at today's price, or null without a price for the nisab metal. */
  nisabValue: number | null;
  /** Fils per gram of fine metal used for the nisab. */
  nisabRate: number | null;
  /** True when the total reaches the nisab. Null when the nisab can't be priced. */
  reachesNisab: boolean | null;
  /** Fils due at 2.5%, or 0 below the nisab. Null when the nisab can't be priced. */
  due: number | null;
  /** Owned gold and silver pieces left out because they have no rate. */
  unpriced: number;
  /** Owned jewellery left out because worn jewellery isn't being counted. */
  excludedJewellery: number;
};

/** Fils per gram of fine metal: the live price, or the person's own 999 rate. */
function fineRate(rates: Rates, metal: Metal): number | null {
  const spot = rates.spot[metal];
  if (spot && spot > 0) return spot;
  const pure = rateFor(rates, metal, 999);
  return pure === null ? null : Math.round((pure * 1000) / 999);
}

export function zakatEstimate(
  pieces: readonly Piece[],
  rates: Rates,
  settings: ZakatSettings,
): ZakatEstimate {
  const lines = new Map<Metal, ZakatLine>();
  let unpriced = 0;
  let excludedJewellery = 0;
  for (const piece of pieces) {
    if (piece.status !== "owned" || !ZAKAT_METALS.includes(piece.metal))
      continue;
    if (
      !settings.includeJewellery &&
      !isBullion(piece) &&
      !piece.heldAsSavings
    ) {
      excludedJewellery += 1;
      continue;
    }
    const rate = rateFor(rates, piece.metal, piece.fineness);
    if (rate === null) {
      unpriced += 1;
      continue;
    }
    const line = lines.get(piece.metal) ?? {
      metal: piece.metal as "gold" | "silver",
      count: 0,
      fineGrams: 0,
      value: 0,
    };
    line.count += 1;
    line.fineGrams += fineGrams(piece.weightMg, piece.fineness);
    line.value += Math.round((piece.weightMg / 1000) * rate);
    lines.set(piece.metal, line);
  }
  const ordered = ZAKAT_METALS.flatMap((m) => {
    const line = lines.get(m);
    return line ? [line] : [];
  });
  const total = ordered.reduce((sum, line) => sum + line.value, 0);
  const nisabRate = fineRate(rates, settings.nisab);
  const nisabValue =
    nisabRate === null
      ? null
      : Math.round(NISAB_GRAMS[settings.nisab] * nisabRate);
  const reachesNisab = nisabValue === null ? null : total >= nisabValue;
  return {
    settings,
    lines: ordered,
    total,
    nisabValue,
    nisabRate,
    reachesNisab,
    due:
      reachesNisab === null
        ? null
        : reachesNisab
          ? Math.round(total * ZAKAT_RATE)
          : 0,
    unpriced,
    excludedJewellery,
  };
}
