// Zakat estimate on whichever mix the person picks: worn jewellery, savings in gold and
// silver, stocks and ETFs, and property. Pure functions, tested in test/zakat.test.mjs.
// This is arithmetic, not a ruling: scholars differ on the nisab standard, on jewellery that
// is worn and on shares, so those are choices the person makes.

import { valueHolding } from "./holdings.ts";
import type { Holding } from "./holdings.ts";
import { fineGrams, isBullion, rateFor } from "./metals.ts";
import type { Metal, Piece, Rates } from "./metals.ts";

/** Grams of fine metal in the nisab for each standard. */
export const NISAB_GRAMS = { gold: 85, silver: 595 } as const;
export const ZAKAT_RATE = 0.025;
/**
 * The share of a company's value taken as zakatable when shares are kept long term and its
 * accounts aren't checked. The National Zakat Foundation (UK) suggests this figure:
 * https://nzf.org.uk/knowledge/zakat-on-share-investments-determining-a-proxy-for-calculation/
 */
export const LONG_TERM_SHARE = 0.25;

export type NisabStandard = keyof typeof NISAB_GRAMS;

/** What can be counted, each on its own switch. */
export const ZAKAT_GROUPS = [
  "jewellery",
  "savings",
  "stocks",
  "property",
] as const;
export type ZakatGroup = (typeof ZAKAT_GROUPS)[number];

export type ZakatSettings = {
  /** Which metal sets the nisab threshold. */
  nisab: NisabStandard;
  /** The groups counted, in any mix. */
  include: Record<ZakatGroup, boolean>;
  /** Shares at their full value, or only the long-term share of it. */
  shares: "full" | "long-term";
};

export const DEFAULT_ZAKAT_SETTINGS: ZakatSettings = {
  nisab: "gold",
  include: { jewellery: true, savings: true, stocks: true, property: true },
  shares: "full",
};

export function readZakatSettings(raw: unknown): ZakatSettings {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<
    string,
    unknown
  >;
  const saved = (
    r.include && typeof r.include === "object" ? r.include : {}
  ) as Record<string, unknown>;
  const included = (group: ZakatGroup): boolean => {
    if (typeof saved[group] === "boolean") return saved[group];
    // The one switch there was before the others were added.
    return group === "jewellery" && r.includeJewellery === false
      ? false
      : DEFAULT_ZAKAT_SETTINGS.include[group];
  };
  return {
    nisab: r.nisab === "silver" ? "silver" : "gold",
    include: {
      jewellery: included("jewellery"),
      savings: included("savings"),
      stocks: included("stocks"),
      property: included("property"),
    },
    shares: r.shares === "long-term" ? "long-term" : "full",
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

export type ZakatGroupTotal = {
  count: number;
  /** Fils that count toward zakat when the group is switched on. */
  value: number;
  /** Owned things of this kind with no price, so not in the value. */
  unpriced: number;
};

export type ZakatEstimate = {
  settings: ZakatSettings;
  /** Every group, whether or not it's switched on. */
  groups: Record<ZakatGroup, ZakatGroupTotal>;
  /** The gold and silver counted. */
  lines: ZakatLine[];
  /** Fils of the groups switched on. */
  total: number;
  /** Fils: the nisab at today's price, or null without a price for the nisab metal. */
  nisabValue: number | null;
  /** Fils per gram of fine metal used for the nisab. */
  nisabRate: number | null;
  /** True when the total reaches the nisab. Null when the nisab can't be priced. */
  reachesNisab: boolean | null;
  /** Fils due at 2.5%, or 0 below the nisab. Null when the nisab can't be priced. */
  due: number | null;
  /** Property owned to live in, keep or rent out: its value isn't zakatable. */
  otherProperty: number;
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
  holdings: readonly Holding[],
  rates: Rates,
  settings: ZakatSettings,
): ZakatEstimate {
  const empty = (): ZakatGroupTotal => ({ count: 0, value: 0, unpriced: 0 });
  const groups: Record<ZakatGroup, ZakatGroupTotal> = {
    jewellery: empty(),
    savings: empty(),
    stocks: empty(),
    property: empty(),
  };
  const add = (group: ZakatGroup, value: number | null) => {
    if (value === null) groups[group].unpriced += 1;
    else {
      groups[group].count += 1;
      groups[group].value += value;
    }
  };

  const lines = new Map<Metal, ZakatLine>();
  for (const piece of pieces) {
    if (piece.status !== "owned" || !ZAKAT_METALS.includes(piece.metal))
      continue;
    const group =
      isBullion(piece) || piece.heldAsSavings ? "savings" : "jewellery";
    const rate = rateFor(rates, piece.metal, piece.fineness);
    const value =
      rate === null ? null : Math.round((piece.weightMg / 1000) * rate);
    add(group, value);
    if (value === null || !settings.include[group]) continue;
    const line = lines.get(piece.metal) ?? {
      metal: piece.metal as "gold" | "silver",
      count: 0,
      fineGrams: 0,
      value: 0,
    };
    line.count += 1;
    line.fineGrams += fineGrams(piece.weightMg, piece.fineness);
    line.value += value;
    lines.set(piece.metal, line);
  }

  let otherProperty = 0;
  for (const holding of holdings) {
    const { units, value } = valueHolding(holding);
    if (units === 0) continue;
    if (holding.kind === "property") {
      if (holding.use === "resale") add("property", value);
      else otherProperty += 1;
    } else
      add(
        "stocks",
        value !== null && settings.shares === "long-term"
          ? Math.round(value * LONG_TERM_SHARE)
          : value,
      );
  }

  const total = ZAKAT_GROUPS.reduce(
    (sum, group) => sum + (settings.include[group] ? groups[group].value : 0),
    0,
  );
  const nisabRate = fineRate(rates, settings.nisab);
  const nisabValue =
    nisabRate === null
      ? null
      : Math.round(NISAB_GRAMS[settings.nisab] * nisabRate);
  const reachesNisab = nisabValue === null ? null : total >= nisabValue;
  return {
    settings,
    groups,
    lines: ZAKAT_METALS.flatMap((metal) => lines.get(metal) ?? []),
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
    otherProperty,
  };
}
