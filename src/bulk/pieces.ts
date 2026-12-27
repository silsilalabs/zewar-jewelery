// Turns spreadsheet rows into pieces, saying what's wrong or was filled in. Pure, tested in
// test/bulk.test.mjs.
import {
  KARAT_FINENESS,
  METAL_NAMES,
  STANDARDS,
  formatGrams,
  formatMoney,
  isBullion,
  isStandard,
  purityLabel,
  standardName,
} from "../metals.ts";
import type { Condition, Metal, Piece, PieceType, Status } from "../metals.ts";
import {
  CONDITIONS,
  PIECE_TYPES,
  STATUSES,
  blankPiece,
  defaultFineness,
  pieceProblems,
} from "../pieces.ts";
import { headingUnit, markTotals, readCells, rowKeys } from "./columns.ts";
import type { Field, Layout, ReadRow } from "./columns.ts";
import { plainWords, readDate, readMoney, readWeight } from "./values.ts";
import type { DateOrder } from "./values.ts";

export type PieceField =
  | "name"
  | "type"
  | "metal"
  | "purity"
  | "weight"
  | "grossWeight"
  | "quantity"
  | "purchaseDate"
  | "purchasedFrom"
  | "pricePaid"
  | "makingCharges"
  | "stonesValue"
  | "mint"
  | "serial"
  | "savings"
  | "condition"
  | "status"
  | "soldDate"
  | "soldPrice"
  | "tags"
  | "notes";

const field = (field: PieceField, label: string, headings = "") => ({
  field,
  label,
  headings: headings.split("|"),
});

export const PIECE_FIELDS: readonly Field<PieceField>[] = [
  field("name", "Name", "piece|item|item name|description|jewellery|jewelry"),
  field("type", "Type", "kind|category|piece type|item type"),
  field("metal", "Metal", "material|metal type"),
  field("purity", "Purity", "karat|carat|kt|fineness|karats|purity karat"),
  field(
    "weight",
    "Metal weight",
    "weight|grams|gold weight|net weight|net wt|wt|silver weight|weight in",
  ),
  field(
    "grossWeight",
    "Total weight",
    "gross weight|gross wt|weight with stones",
  ),
  field("quantity", "Quantity", "qty|count|pieces|pcs|no of pieces"),
  field(
    "purchaseDate",
    "Date bought",
    "date|purchase date|date purchased|date of purchase|bought on|bought|purchased",
  ),
  field(
    "purchasedFrom",
    "Bought from",
    "shop|store|jeweller|jeweler|seller|purchased from|vendor|dealer",
  ),
  field(
    "pricePaid",
    "Total paid",
    "paid|price|price paid|cost|amount|amount paid|purchase price|total|total price|total cost",
  ),
  field(
    "makingCharges",
    "Making charges",
    "making|making charge|premium|labour",
  ),
  field("stonesValue", "Stones value", "stones|stone value|diamond value"),
  field("mint", "Mint or brand", "mint|brand|refiner|refinery"),
  field("serial", "Serial number", "serial|serial no|certificate number"),
  field(
    "savings",
    "Kept as savings",
    "savings|held as savings|kept as savings not worn",
  ),
  field("condition", "Condition"),
  field("status", "Status"),
  field("soldDate", "Date sold", "sold on|sale date|sold date"),
  field("soldPrice", "Sold for", "sold price|sale price|selling price"),
  field("tags", "Tags", "tag|labels"),
  field("notes", "Notes", "note|comments|comment|remarks"),
];

const TYPE_WORDS: Record<string, PieceType> = {
  ring: "ring",
  rings: "ring",
  necklace: "necklace",
  necklaces: "necklace",
  mangalsutra: "necklace",
  choker: "necklace",
  chain: "chain",
  chains: "chain",
  bangle: "bangle",
  bangles: "bangle",
  kada: "bangle",
  bracelet: "bracelet",
  bracelets: "bracelet",
  earring: "earrings",
  earrings: "earrings",
  jhumka: "earrings",
  jhumkas: "earrings",
  studs: "earrings",
  pendant: "pendant",
  pendants: "pendant",
  locket: "pendant",
  set: "set",
  sets: "set",
  coin: "coin",
  coins: "coin",
  sovereign: "coin",
  krugerrand: "coin",
  bar: "bar",
  bars: "bar",
  ingot: "bar",
  biscuit: "bar",
  other: "other",
};

/** The kind named last, since "necklace set" is a set and "coin pendant" is a pendant. */
function typeIn(text: string): PieceType | null {
  const word = plainWords(text)
    .filter((w) => Object.hasOwn(TYPE_WORDS, w))
    .at(-1);
  return word ? TYPE_WORDS[word] : null;
}

const METAL_WORDS: Record<string, Metal> = {
  gold: "gold",
  au: "gold",
  silver: "silver",
  ag: "silver",
  sterling: "silver",
  platinum: "platinum",
  pt: "platinum",
  palladium: "palladium",
  pd: "palladium",
};

/** Every metal named in a text. */
function metalsIn(text: string): Metal[] {
  const found = plainWords(text)
    .filter((w) => Object.hasOwn(METAL_WORDS, w))
    .map((w) => METAL_WORDS[w]);
  return [...new Set(found)];
}

const NAMED_PURITY: Record<string, number> = {
  sterling: 925,
  britannia: 958,
  fine: 999,
  pure: 999,
};

/** The karat in "22K", "22 kt" or "22 carat", or null. */
function karatIn(text: string): number | null {
  const match =
    /(?:^|\D)(\d{1,2})\s*(?:k|kt|ct|karats?|carats?)(?![a-z])/i.exec(text);
  return match ? Number(match[1]) : null;
}

/** Parts per thousand from "22K", "22", "916", "91.6%", "0.925" or "sterling". Null if none. */
function readPurity(text: string, metal: Metal): number | null {
  const karat = karatIn(text);
  if (karat !== null) return KARAT_FINENESS[karat] ?? null;
  const match = /(\d*\.?\d+)\s*(%?)/.exec(text);
  if (!match) {
    const word = plainWords(text).find((w) => Object.hasOwn(NAMED_PURITY, w));
    return word ? NAMED_PURITY[word] : null;
  }
  const number = Number(match[1]);
  if (metal === "gold" && !match[2] && KARAT_FINENESS[number])
    return KARAT_FINENESS[number];
  const parts =
    number <= 1
      ? number * 1000
      : number <= 100
        ? number * 10
        : number > 1000
          ? number / 10
          : number;
  // 999.9 and 9999 are sold as 999 fine, and 22K gold is stamped 916 or 917.
  if (parts >= 999 && parts <= 1000) return 999;
  const whole = Math.round(parts);
  return metal === "gold" && whole === 917 ? 916 : whole;
}

function choice<T extends string>(
  text: string,
  options: Record<T, string>,
  others: Record<string, T> = {},
): T | null {
  const plain = plainWords(text).join(" ");
  if (Object.hasOwn(others, plain)) return others[plain];
  return (
    (Object.keys(options) as T[]).find(
      (o) => o === plain || options[o].toLowerCase() === plain,
    ) ?? null
  );
}

const names = (options: Record<string, string>) =>
  Object.values(options).join(", ");

const YES = /^(yes|y|true|1|x|✓)$/i;
const NO = /^(no|n|false|0)$/i;

export type PieceRow = ReadRow<PieceField> & { piece: Piece };

const same = (a: Piece, b: Piece) =>
  a.name.trim().toLowerCase() === b.name.trim().toLowerCase() &&
  a.metal === b.metal &&
  a.fineness === b.fineness &&
  a.weightMg === b.weightMg &&
  a.purchaseDate === b.purchaseDate &&
  a.pricePaid === b.pricePaid &&
  a.serial === b.serial;

export function readPieces(
  layout: Layout<PieceField>,
  {
    existing,
    order,
    today,
    idFor,
  }: {
    existing: readonly Piece[];
    order: DateOrder;
    today: string;
    /** The same id for the same row every time, so a second try never adds it twice. */
    idFor: (key: string) => string;
  },
): PieceRow[] {
  const keys = rowKeys(layout.rows);
  const unit = Object.fromEntries(
    layout.fields.map((f, i) => [
      f,
      layout.heading === null ? "" : headingUnit(layout.names[i]),
    ]),
  ) as Partial<Record<PieceField, string>>;
  const now = Date.now();
  const earlier: PieceRow[] = [];

  for (const [index, row] of layout.rows.entries()) {
    const { cells, problems } = readCells(row, layout);
    const notes: string[] = [];
    const cell = (f: PieceField) => cells[f] ?? "";
    const wrong = (f: PieceField, text: string) => {
      if (!problems.some((p) => p.field === f))
        problems.push({ field: f, text });
    };
    const words = (f: PieceField, label: string, max: number) => {
      if (cell(f).length > max)
        wrong(f, `The ${label} is longer than ${max} letters.`);
      return cell(f);
    };
    const money = (f: PieceField): number | null => {
      if (!cell(f)) return null;
      const read = readMoney(cell(f), 2, unit[f]);
      if (typeof read === "string") wrong(f, read);
      else if (read.currency && read.currency !== "AED")
        wrong(f, `Pieces are in dirhams. Change ${read.currency} to AED.`);
      else if (read.negative) wrong(f, "An amount can't be below zero.");
      else return read.value;
      return null;
    };
    const weight = (f: PieceField): number | null => {
      if (!cell(f)) return null;
      const mg = readWeight(cell(f), unit[f]);
      if (mg === null)
        wrong(f, `“${cell(f)}” isn't a weight in grams, like 12.5.`);
      return mg;
    };
    const date = (f: PieceField): string | null => {
      if (!cell(f)) return null;
      const iso = readDate(cell(f), order);
      if (!iso) wrong(f, `“${cell(f)}” isn't a date like 25/12/2024.`);
      else if (iso > today) wrong(f, "That date is in the future.");
      return iso;
    };

    const name = words("name", "name", 120);
    const typeGiven = cell("type");
    const type = typeIn(typeGiven || name) ?? "other";
    if (typeGiven && !typeIn(typeGiven))
      wrong("type", `“${typeGiven}” isn't one of ${names(PIECE_TYPES)}.`);
    if (!typeGiven)
      notes.push(
        type === "other"
          ? "No type given, so it's Other."
          : `${PIECE_TYPES[type]}, from its name.`,
      );

    const purityGiven = cell("purity");
    const metalGiven = cell("metal");
    const described = `${metalGiven} ${purityGiven}`;
    if (/plated|filled|vermeil/i.test(`${described} ${name}`))
      wrong(
        "metal",
        "Plated pieces aren't worth their weight in the metal. Leave it out.",
      );
    let metals = metalsIn(described);
    if (
      metalGiven &&
      !metalsIn(metalGiven).length &&
      karatIn(metalGiven) === null
    )
      wrong("metal", `“${metalGiven}” isn't one of ${names(METAL_NAMES)}.`);
    if (!metals.length) {
      if (karatIn(described) !== null) metals = ["gold"];
      else {
        metals = metalsIn(name);
        if (!metals.length && karatIn(name) !== null) metals = ["gold"];
      }
      if (metals.length === 1)
        notes.push(`${METAL_NAMES[metals[0]]}, from what's written.`);
    }
    if (metals.length !== 1)
      wrong("metal", `Say which metal: ${names(METAL_NAMES)}.`);
    const metal = metals[0] ?? "gold";

    // The purity can stand in its own cell, with the metal, or in the name.
    const purityText =
      purityGiven ||
      (/\d|sterling|britannia/i.test(metalGiven) ? metalGiven : "") ||
      (karatIn(name) !== null || /sterling|britannia/i.test(name) ? name : "");
    const purity = purityText ? readPurity(purityText, metal) : null;
    const fits = purity !== null && isStandard(metal, purity);
    const fineness = fits ? purity : defaultFineness(metal, type);
    if (purityText && !fits)
      wrong(
        "purity",
        `“${purityText}” isn't one of the purities for ${METAL_NAMES[metal].toLowerCase()}: ${STANDARDS[metal].map((s) => s.label).join(", ")}.`,
      );
    else if (!purityText && metals.length === 1)
      notes.push(
        `No purity given, so it's the usual ${purityLabel(metal, fineness)}.`,
      );

    if (cell("quantity") && !/^1(\.0+)?$/.test(cell("quantity")))
      wrong(
        "quantity",
        "Each row is one piece. Give each its own row, or enter the weight and price of all of them and make this 1.",
      );

    const bullion = isBullion({ type });
    const aside = (f: PieceField, label: string) => {
      if (cell(f) && !/^0+(\.0+)?$/.test(cell(f)))
        notes.push(
          `${label} isn't kept for ${bullion ? "coins and bars" : "jewellery"}.`,
        );
    };
    if (bullion) {
      aside("grossWeight", "Total weight");
      aside("stonesValue", "Stones value");
    } else {
      aside("mint", "Mint or brand");
      aside("serial", "Serial number");
    }

    const soldPrice = money("soldPrice");
    const soldDate = date("soldDate");
    const statusGiven = cell("status");
    const status: Status | null = statusGiven
      ? choice(statusGiven, STATUSES, {
          own: "owned",
          have: "owned",
          "given away": "gifted",
          given: "gifted",
        })
      : cell("soldPrice") || cell("soldDate")
        ? "sold"
        : "owned";
    if (!status)
      wrong("status", `“${statusGiven}” isn't one of ${names(STATUSES)}.`);
    if (statusGiven && status !== "sold" && (soldPrice || soldDate))
      wrong(
        "status",
        "It has a sale, but its status isn't Sold. Change one of them.",
      );

    const condition: Condition | null = cell("condition")
      ? choice(cell("condition"), CONDITIONS)
      : "good";
    if (!condition)
      wrong(
        "condition",
        `“${cell("condition")}” isn't one of ${names(CONDITIONS)}.`,
      );
    const savings = cell("savings");
    if (savings && !YES.test(savings) && !NO.test(savings))
      wrong("savings", "Enter yes or no.");

    const tags = [
      ...new Set(
        cell("tags")
          .split(/[,;\n]/)
          .map((t) => t.trim())
          .filter(Boolean),
      ),
    ];
    if (tags.length > 20 || tags.some((t) => t.length > 40))
      wrong("tags", "Use up to 20 tags of up to 40 letters each.");

    const paid = money("pricePaid");
    if (!cell("pricePaid"))
      notes.push("No price paid, so it counts as a gift.");
    const purchaseDate = date("purchaseDate");
    const gross = bullion ? null : weight("grossWeight") || null;
    const id = idFor(keys[index]);
    const piece: Piece = {
      // A moment apart, so they list in the order they were pasted.
      ...blankPiece(new Date(now - index)),
      id,
      name,
      type,
      metal,
      fineness,
      weightMg: weight("weight") ?? 0,
      grossWeightMg: gross,
      purchaseDate,
      purchasedFrom: words("purchasedFrom", "shop's name", 120),
      pricePaid: paid ?? 0,
      makingCharges: money("makingCharges"),
      stonesValue: bullion ? null : money("stonesValue"),
      mint: bullion ? words("mint", "mint's name", 120) : "",
      serial: bullion ? words("serial", "serial number", 60) : "",
      heldAsSavings: !bullion && YES.test(savings),
      condition: condition ?? "good",
      status: status ?? "owned",
      soldDate: status === "sold" ? soldDate : null,
      soldPrice: status === "sold" ? soldPrice : null,
      tags,
      notes: words("notes", "note", 4000),
    };
    const FIELD_OF: Partial<Record<keyof Piece, PieceField>> = {
      weightMg: "weight",
      grossWeightMg: "grossWeight",
      fineness: "purity",
    };
    for (const [key, text] of Object.entries(pieceProblems(piece))) {
      const f = (FIELD_OF[key as keyof Piece] ?? key) as PieceField;
      // With the price unread, comparing the making charges to it says nothing.
      if (
        f === "makingCharges" &&
        problems.some((p) => p.field === "pricePaid")
      )
        continue;
      wrong(f, text);
    }

    const twinHere = earlier.find((r) => same(r.piece, piece));
    if (twinHere) notes.push(`The same as row ${twinHere.line}.`);
    const saved = existing.some((p) => p.id === id);
    earlier.push({
      key: keys[index],
      line: row.line,
      cells,
      problems,
      notes,
      saved,
      twin:
        !saved && existing.some((p) => same(p, piece))
          ? "Already in your pieces."
          : null,
      title: name,
      what: [
        PIECE_TYPES[type],
        standardName(metal, fineness),
        piece.weightMg ? formatGrams(piece.weightMg) : "",
        piece.grossWeightMg ? `${formatGrams(piece.grossWeightMg)} in all` : "",
        piece.purchasedFrom,
        piece.status === "sold" && piece.soldPrice !== null
          ? `sold for ${formatMoney(piece.soldPrice)}`
          : piece.status === "gifted"
            ? "given away"
            : "",
      ].filter(Boolean),
      date: purchaseDate,
      amount: paid === null ? "" : formatMoney(paid),
      piece,
    });
  }
  markTotals(earlier, layout.rows);
  return earlier;
}
