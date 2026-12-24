// The shapes a piece can show when it has no photo. Pure, so tests and imports can share
// them; the drawings are in src/PieceIcon.tsx.
import type { Piece, PieceType } from "./metals.ts";

/** Each kind's shapes and their names. The first is what a piece of that kind shows until another is picked. */
export const ICONS_BY_TYPE = {
  ring: {
    "ring-solitaire": "Solitaire",
    "ring-band": "Plain band",
    "ring-stones": "Stone band",
    "ring-halo": "Halo",
    "ring-emerald": "Emerald cut",
    "ring-trilogy": "Three stones",
    "ring-signet": "Signet",
    "ring-linked": "Linked",
  },
  necklace: {
    "necklace-drop": "Drop",
    "necklace-choker": "Choker",
    "necklace-collar": "Collar",
    "necklace-layered": "Layered",
    "necklace-pearls": "Pearls",
    "necklace-mangalsutra": "Mangalsutra",
  },
  chain: {
    "chain-cable": "Cable",
    "chain-rope": "Rope",
    "chain-box": "Box",
    "chain-figaro": "Figaro",
    "chain-ball": "Ball",
  },
  bangle: {
    "bangle-plain": "Plain",
    "bangle-pair": "Pair",
    "bangle-stones": "Stones",
    "bangle-twisted": "Twisted",
    "bangle-kada": "Kada",
    "bangle-cuff": "Cuff",
  },
  bracelet: {
    "bracelet-links": "Links",
    "bracelet-charms": "Charms",
    "bracelet-tennis": "Tennis",
    "bracelet-beads": "Beads",
  },
  earrings: {
    "earrings-studs": "Studs",
    "earrings-hoops": "Hoops",
    "earrings-drops": "Drops",
    "earrings-jhumka": "Jhumka",
    "earrings-chandelier": "Chandelier",
  },
  pendant: {
    "pendant-teardrop": "Teardrop",
    "pendant-heart": "Heart",
    "pendant-locket": "Locket",
    "pendant-crescent": "Crescent",
    "pendant-star": "Star",
    "pendant-bar": "Bar pendant",
  },
  set: {
    "set-necklace": "Necklace and earrings",
    "set-ring": "Ring and earrings",
  },
  coin: {
    "coin-single": "Coin",
    "coin-stack": "Coin stack",
  },
  bar: {
    "bar-ingot": "Ingot",
    "bar-minted": "Minted bar",
    "bar-stack": "Bar stack",
  },
  other: {
    "other-gem": "Gem",
    "other-brooch": "Brooch",
    "other-tiara": "Tiara",
    "other-tikka": "Tikka",
    "other-nose-ring": "Nose ring",
    "other-anklet": "Anklet",
    "other-watch": "Watch",
  },
} as const satisfies Record<PieceType, Record<string, string>>;

type Groups = typeof ICONS_BY_TYPE;
export type PieceIconId = {
  [T in PieceType]: Extract<keyof Groups[T], string>;
}[PieceType];

/** The shapes for one kind, in the order they're offered. */
export function iconsFor(type: PieceType): PieceIconId[] {
  return Object.keys(ICONS_BY_TYPE[type]) as PieceIconId[];
}

const TYPE_OF = new Map(
  (Object.keys(ICONS_BY_TYPE) as PieceType[]).flatMap((type) =>
    iconsFor(type).map((icon) => [icon, type] as const),
  ),
);

export function isPieceIcon(value: unknown): value is PieceIconId {
  return TYPE_OF.has(value as PieceIconId);
}

export function iconName(icon: PieceIconId): string {
  const names: Record<string, string> = ICONS_BY_TYPE[TYPE_OF.get(icon)!];
  return names[icon];
}

/** The shape a piece shows: the one picked for it, or the usual one for its kind. */
export function shownIcon(piece: Pick<Piece, "icon" | "type">): PieceIconId {
  return piece.icon ?? iconsFor(piece.type)[0];
}

/** What to store for a picked shape: null for the kind's usual one, so it follows a change of kind. */
export function pickIcon(
  icon: PieceIconId,
  type: PieceType,
): PieceIconId | null {
  return icon === iconsFor(type)[0] ? null : icon;
}

/** The picked shape after a change of kind: one of the old kind's goes, one from elsewhere was deliberate and stays. */
export function iconAfterTypeChange(
  icon: PieceIconId | null,
  from: PieceType,
  to: PieceType,
): PieceIconId | null {
  if (icon === null || from === to) return icon;
  return TYPE_OF.get(icon) === from ? null : pickIcon(icon, to);
}
