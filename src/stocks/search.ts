// Finds a stock or ETF by name or ticker, so its details can be filled in. Pure, tested in
// test/stocks.test.mjs.
import type { Market } from "../holdings.ts";
import { ABU_DHABI, DUBAI, DUBAI_ETFS, OTHER_WORDS } from "./known.ts";

export type Stock = {
  ticker: string;
  name: string;
  kind: "stock" | "etf";
  market: Market;
  currency: string;
  /** Where it trades, for telling two apart. */
  place: string;
};

export type Listed = Stock & {
  /** What is searched: its name, and its other words, in plain letters. */
  words: string;
  /** The ticker in plain letters. */
  code: string;
  /** Words and ticker run together, to rule most out quickly. */
  packed: string;
};

/** Plain lower-case words: "Coca-Cola" and "coca cola" are the same. */
function plain(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/['’.]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

const squash = (text: string) => text.replace(/ /g, "");

function listed(stock: Stock, other: string): Listed {
  const etf = stock.kind === "etf" ? "etf" : "";
  const words = plain(`${stock.name} ${other} ${etf}`);
  const ticker = squash(plain(stock.ticker));
  return { ...stock, words, packed: squash(words) + ticker, code: ticker };
}

const byHand = (lines: string, kind: Stock["kind"], place: string) =>
  lines
    .trim()
    .split("\n")
    .map((line) => {
      const [ticker, name, other = ""] = line.split("|");
      return listed(
        { ticker, name, kind, market: "uae", currency: "AED", place },
        other,
      );
    });

/** One exchange in us.json or world.json. Each row is a ticker and a name. */
export type Exchange = {
  place: string;
  market: Market;
  currency: string;
  kind: Stock["kind"];
  rows: string[][];
};

/** The UAE companies, which come with the app. */
export function uaeStocks(): Listed[] {
  return [
    ...byHand(DUBAI, "stock", "Dubai"),
    ...byHand(ABU_DHABI, "stock", "Abu Dhabi"),
    ...byHand(DUBAI_ETFS, "etf", "Dubai"),
  ];
}

/** The rows of a downloaded list, ready to search. */
export function readExchanges(exchanges: readonly Exchange[]): Listed[] {
  return exchanges.flatMap(({ rows, ...where }) =>
    rows.map(([ticker, name]) =>
      listed(
        { ticker, name, ...where },
        OTHER_WORDS[`${where.place} ${ticker}`] ?? "",
      ),
    ),
  );
}

/** How well one matches, 0 being best, or null when it doesn't. */
function rank(
  stock: Listed,
  query: string,
  whole: string,
  parts: string[],
): number | null {
  if (!stock.packed.includes(parts[0])) return null;
  const one = parts.length === 1;
  if (one && stock.code === whole) return 0;
  // Many little-known funds start with "S&P 500", so that says little about a fund.
  if (stock.kind === "stock" && stock.words.startsWith(query)) return 1;
  if (one && stock.code.startsWith(whole)) return 2;
  const words = [...stock.words.split(" "), stock.code];
  if (parts.every((part) => words.some((word) => word.startsWith(part))))
    return 3;
  // "jp morgan" for JPMorgan.
  return whole.length > 3 && stock.packed.startsWith(whole) ? 4 : null;
}

export function searchStocks(
  list: readonly Listed[],
  text: string,
  limit = 6,
): Listed[] {
  const query = plain(text);
  if (!query) return [];
  const parts = query.split(" ");
  const whole = squash(query);
  const groups: Listed[][] = [[], [], [], [], []];
  for (const stock of list) {
    const at = rank(stock, query, whole, parts);
    if (at !== null) groups[at].push(stock);
  }
  return groups.flat().slice(0, limit);
}
