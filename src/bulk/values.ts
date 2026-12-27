// Reads dates, numbers and money the way people write them in spreadsheets. Anything that
// could mean two things is refused, not guessed. Pure, tested in test/bulk.test.mjs.
import { TROY_OUNCE_GRAMS } from "../metals.ts";
import { parseDecimal } from "../holdings.ts";

const CODES = new Set(Intl.supportedValuesOf("currency"));
const SIGNS: Record<string, string> = {
  dh: "AED",
  dhs: "AED",
  dirham: "AED",
  dirhams: "AED",
  دإ: "AED",
  درهم: "AED",
  $: "USD",
  us$: "USD",
  "€": "EUR",
  "£": "GBP",
  "₹": "INR",
};

export function isCurrency(code: string): boolean {
  return CODES.has(code);
}

/** The currency a short text stands for, such as AED for "Dhs.", or null. */
export function currencyIn(text: string): string | null {
  const plain = text.replace(/[.\s]/g, "").toLowerCase();
  if (Object.hasOwn(SIGNS, plain)) return SIGNS[plain];
  return CODES.has(plain.toUpperCase()) ? plain.toUpperCase() : null;
}

export type Quantity = {
  /** Digits and at most one point, as parseDecimal reads. */
  digits: string;
  negative: boolean;
  /** Whatever stood around the number, such as "AED" or "g". */
  unit: string;
};

/**
 * Splits "AED 1,250.50" into its number and unit. Null when it isn't one plain number:
 * "12,5" could be 12.5 or 125.
 */
export function readQuantity(text: string): Quantity | null {
  const latin = text
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660))
    .replace(/\u066B/g, ".")
    .replace(/\u066C/g, ",");
  const match = /^(\D*?)(\d[\d,.]*|\.\d+)(\D*)$/.exec(latin.trim());
  if (!match) return null;
  const [, before, number, after] = match;
  const grouped = /^(\d+|\d{1,3}(,\d{2,3})*,\d{3})?(\.\d*)?$/;
  if (!grouped.test(number)) return null;
  const around = `${before} ${after}`;
  return {
    digits: number.replace(/,/g, ""),
    negative: /[-−(]/.test(around),
    unit: around.replace(/[-−()+]/g, " ").trim(),
  };
}

const GRAMS: Record<string, number> = {
  "": 1,
  g: 1,
  gm: 1,
  gms: 1,
  gr: 1,
  gram: 1,
  grams: 1,
  kg: 1000,
  // Precious metals are weighed in troy ounces.
  oz: TROY_OUNCE_GRAMS,
  ozt: TROY_OUNCE_GRAMS,
  ounce: TROY_OUNCE_GRAMS,
  ounces: TROY_OUNCE_GRAMS,
  "troy oz": TROY_OUNCE_GRAMS,
  tola: 11.6638038,
  tolas: 11.6638038,
};

/** Milligrams, from "12.5", "12.5 g", "1 oz" or a number under a heading like "Weight (oz)". */
export function readWeight(text: string, columnUnit = ""): number | null {
  const q = readQuantity(text);
  if (!q || q.negative) return null;
  const unit = (q.unit || columnUnit).toLowerCase().replace(/\.$/, "");
  if (!Object.hasOwn(GRAMS, unit)) return null;
  if (GRAMS[unit] === 1) return parseDecimal(q.digits, 3);
  const mg = Math.round(Number(q.digits) * GRAMS[unit] * 1000);
  return Number.isSafeInteger(mg) ? mg : null;
}

export type Money = {
  value: number;
  negative: boolean;
  /** The currency written with it, or null. */
  currency: string | null;
};

/** An amount in whole 10^-places, or what's wrong with it in plain words. */
export function readMoney(
  text: string,
  places: number,
  columnUnit = "",
): Money | string {
  const q = readQuantity(text);
  if (!q) return `“${text}” isn't an amount like 1250.50.`;
  const unit = q.unit || columnUnit;
  if (/^(GBX|GBp|p|pence)$/.test(unit))
    return "That's in pence. Change it to pounds.";
  const currency = unit ? currencyIn(unit) : null;
  if (unit && !currency) return `“${unit}” isn't a known currency.`;
  const value = parseDecimal(q.digits, places);
  if (value === null)
    return `“${text}” is too large, or has more than ${places} decimal places.`;
  return { value, negative: q.negative && value > 0, currency };
}

export type DateOrder = "day" | "month";
const NUMERIC = /^(\d{1,2})[-/. ](\d{1,2})[-/. ](\d{4}|\d{2})$/;
const MONTHS = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");

const withoutTime = (text: string) =>
  text.trim().replace(/[T ,]+\d{1,2}:\d{2}.*$/, "");

/**
 * Whether dates like 3/4/2025 put the day or the month first. One with a number above 12
 * settles it for all of them. Otherwise it's the day, as in the UAE, and `unsure` is true.
 */
export function dateOrderOf(texts: readonly string[]): {
  order: DateOrder;
  unsure: boolean;
} {
  let day = false;
  let month = false;
  let open = false;
  for (const text of texts) {
    const match = NUMERIC.exec(withoutTime(text));
    if (!match) continue;
    const [first, second] = [Number(match[1]), Number(match[2])];
    if (first > 12) day = true;
    else if (second > 12) month = true;
    else if (first !== second) open = true;
  }
  return {
    order: month && !day ? "month" : "day",
    unsure: open && day === month,
  };
}

/** YYYY-MM-DD, or null for anything that isn't a real day. */
export function readDate(source: string, order: DateOrder): string | null {
  const text = withoutTime(source);
  let year = "";
  let month = 0;
  let day = 0;
  let match;
  if ((match = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(text))) {
    [year, month, day] = [match[1], Number(match[2]), Number(match[3])];
  } else if ((match = NUMERIC.exec(text))) {
    const [first, second] = [Number(match[1]), Number(match[2])];
    [day, month] = order === "day" ? [first, second] : [second, first];
    year = match[3];
  } else {
    const named =
      /^(\d{1,2})(?:st|nd|rd|th)?[-/ ,]+([a-z]{3,9})\.?[-/ ,]+(\d{4}|\d{2})$/i.exec(
        text,
      );
    const american =
      /^([a-z]{3,9})\.?[-/ ]+(\d{1,2})(?:st|nd|rd|th)?[-/ ,]+(\d{4}|\d{2})$/i.exec(
        text,
      );
    const [d, name, y] = named
      ? [named[1], named[2], named[3]]
      : american
        ? [american[2], american[1], american[3]]
        : ["", "", ""];
    month = MONTHS.indexOf(name.slice(0, 3).toLowerCase()) + 1;
    day = Number(d);
    year = y;
  }
  if (!month || !day || !year) return null;
  if (year.length === 2) {
    const now = new Date().getFullYear() % 100;
    year = (Number(year) > now ? "19" : "20") + year;
  }
  const two = (n: number) => String(n).padStart(2, "0");
  const iso = `${year}-${two(month)}-${two(day)}`;
  const real = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(real.getTime()) && real.toISOString().startsWith(iso)
    ? iso
    : null;
}

/** Lower-case words, for matching a cell against a list. */
export function plainWords(text: string): string[] {
  return text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
}
