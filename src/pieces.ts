// Piece labels, defaults and checks. Pure, so tests and imports can share them.
import {
  KARAT_FINENESS,
  METAL_NAMES,
  STANDARDS,
  isMetal,
  isStandard,
  purityLabel,
} from "./metals.ts";
import { isPieceIcon } from "./pieceIcons.ts";
import type { Condition, Metal, Piece, PieceType, Status } from "./metals.ts";

export const PIECE_TYPES: Record<PieceType, string> = {
  ring: "Ring",
  necklace: "Necklace",
  chain: "Chain",
  bangle: "Bangle",
  bracelet: "Bracelet",
  earrings: "Earrings",
  pendant: "Pendant",
  set: "Set",
  coin: "Coin",
  bar: "Bar",
  other: "Other",
};

export const CONDITIONS: Record<Condition, string> = {
  new: "New",
  excellent: "Excellent",
  good: "Good",
  worn: "Worn",
  damaged: "Damaged",
};

export const STATUSES: Record<Status, string> = {
  owned: "Owned",
  sold: "Sold",
  gifted: "Given away",
};

export function newId(): string {
  return crypto.randomUUID();
}

export function blankPiece(now: Date): Piece {
  const stamp = now.toISOString();
  return {
    id: newId(),
    name: "",
    type: "ring",
    metal: "gold",
    fineness: 916,
    weightMg: 0,
    grossWeightMg: null,
    purchaseDate: null,
    purchasedFrom: "",
    pricePaid: 0,
    makingCharges: null,
    stonesValue: null,
    mint: "",
    serial: "",
    heldAsSavings: false,
    includeInSifr: true,
    condition: "good",
    status: "owned",
    soldDate: null,
    soldPrice: null,
    notes: "",
    tags: [],
    photoIds: [],
    icon: null,
    created: stamp,
    updated: stamp,
  };
}

function text(value: unknown, max = 500): string {
  return typeof value === "string" ? value.slice(0, max) : "";
}

function whole(value: unknown): number | null {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0
    ? value
    : null;
}

function day(value: unknown): string | null {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? value
    : null;
}

function oneOf<T extends string>(
  value: unknown,
  options: Record<T, string>,
  fallback: T,
): T {
  return typeof value === "string" && value in options
    ? (value as T)
    : fallback;
}

/** The usual purity for a metal and kind: 22K for gold jewellery, 999 fine for coins, bars and other metals. */
export function defaultFineness(metal: Metal, type: PieceType): number {
  if (metal === "gold" && type !== "coin" && type !== "bar") return 916;
  if (metal === "silver" && type !== "coin" && type !== "bar") return 925;
  return STANDARDS[metal][0].fineness;
}

/**
 * Checks a stored or imported piece and fills safe defaults. Returns null when it
 * lacks what a valuation needs: an id, a known metal and purity, and a positive weight.
 * Records from the first version (gold only, with a karat and goldWeightMg) are read too.
 */
export function normalizePiece(raw: unknown): Piece | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const id = text(r.id, 64);
  const metal: Metal | null =
    r.metal === undefined ? "gold" : isMetal(r.metal) ? r.metal : null;
  const fineness =
    r.fineness === undefined && typeof r.karat === "number"
      ? KARAT_FINENESS[r.karat]
      : r.fineness;
  const weightMg = whole(r.weightMg ?? r.goldWeightMg);
  if (
    !/^[A-Za-z0-9_-]{1,64}$/.test(id) ||
    !metal ||
    !isStandard(metal, fineness) ||
    !weightMg
  )
    return null;
  const stamp =
    typeof r.created === "string" ? r.created : new Date(0).toISOString();
  return {
    id,
    name: text(r.name, 120),
    type: oneOf(r.type, PIECE_TYPES, "other"),
    metal,
    fineness: fineness as number,
    weightMg,
    grossWeightMg: whole(r.grossWeightMg),
    purchaseDate: day(r.purchaseDate),
    purchasedFrom: text(r.purchasedFrom, 120),
    pricePaid: whole(r.pricePaid) ?? 0,
    makingCharges: whole(r.makingCharges),
    stonesValue: whole(r.stonesValue),
    mint: text(r.mint, 120),
    serial: text(r.serial, 60),
    heldAsSavings: r.heldAsSavings === true,
    includeInSifr: r.includeInSifr !== false,
    condition: oneOf(r.condition, CONDITIONS, "good"),
    status: oneOf(r.status, STATUSES, "owned"),
    soldDate: day(r.soldDate),
    soldPrice: whole(r.soldPrice),
    notes: text(r.notes, 4000),
    tags: Array.isArray(r.tags)
      ? r.tags
          .filter((t): t is string => typeof t === "string")
          .map((t) => t.slice(0, 40))
          .slice(0, 20)
      : [],
    photoIds: Array.isArray(r.photoIds)
      ? r.photoIds
          .filter((t): t is string => typeof t === "string")
          .slice(0, 12)
      : [],
    icon: isPieceIcon(r.icon) ? r.icon : null,
    created: stamp,
    updated: typeof r.updated === "string" ? r.updated : stamp,
  };
}

/** Problems that stop a piece from being saved, keyed by field. */
export function pieceProblems(
  piece: Piece,
): Partial<Record<keyof Piece, string>> {
  const problems: Partial<Record<keyof Piece, string>> = {};
  if (!piece.name.trim()) problems.name = "Give the piece a name.";
  const metal = METAL_NAMES[piece.metal].toLowerCase();
  if (piece.weightMg <= 0)
    problems.weightMg = `Enter the ${metal} weight in grams.`;
  if (!isStandard(piece.metal, piece.fineness))
    problems.fineness = `Pick a purity for ${metal}.`;
  if (piece.grossWeightMg !== null && piece.grossWeightMg < piece.weightMg) {
    problems.grossWeightMg = `The total weight can't be less than the ${metal} weight.`;
  }
  if (piece.makingCharges !== null && piece.makingCharges > piece.pricePaid) {
    problems.makingCharges =
      piece.type === "coin" || piece.type === "bar"
        ? "The premium can't be more than the price paid."
        : "Making charges can't be more than the price paid.";
  }
  if (piece.status === "sold" && piece.soldPrice === null) {
    problems.soldPrice = "Enter what it sold for.";
  }
  if (
    piece.purchaseDate &&
    piece.soldDate &&
    piece.soldDate < piece.purchaseDate
  ) {
    problems.soldDate = "The sale date is before the purchase date.";
  }
  return problems;
}

export type PieceSort = "newest" | "value" | "gain" | "weight" | "name";

/** Jewellery, or coins and bars. */
export type Kind = "all" | "jewellery" | "bullion";

export function matchesQuery(piece: Piece, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return [
    piece.name,
    piece.purchasedFrom,
    PIECE_TYPES[piece.type],
    METAL_NAMES[piece.metal],
    purityLabel(piece.metal, piece.fineness),
    String(piece.fineness),
    piece.mint,
    piece.serial,
    ...piece.tags,
  ]
    .join(" ")
    .toLowerCase()
    .includes(q);
}
