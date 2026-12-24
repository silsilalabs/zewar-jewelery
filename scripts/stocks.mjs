// Rebuilds the lists searched when adding a stock or ETF: src/stocks/us.json and
// src/stocks/world.json. They come from FinanceDatabase, a free open source project that
// is updated weekly (MIT licence, https://github.com/JerBouma/FinanceDatabase).
//
//   node scripts/stocks.mjs            downloads it, about 20 MB; needs bunzip2
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { POPULAR_ETFS } from "../src/stocks/known.ts";

const SOURCE =
  "https://raw.githubusercontent.com/JerBouma/FinanceDatabase/main/compression/";
const US = "NMS NGM NCM NYQ ASE PCX BTS PNK".split(" ");
/** One exchange for each place, so a share listed all over Europe shows once or twice. */
const WORLD = {
  LSE: "London",
  GER: "Germany",
  PAR: "Paris",
  AMS: "Amsterdam",
  MIL: "Milan",
  MCE: "Madrid",
  BRU: "Brussels",
  LIS: "Lisbon",
  ISE: "Dublin",
  EBS: "Switzerland",
  STO: "Stockholm",
  CPH: "Copenhagen",
  HEL: "Helsinki",
  OSL: "Oslo",
  TOR: "Toronto",
  ASX: "Australia",
  NZE: "New Zealand",
  HKG: "Hong Kong",
  SES: "Singapore",
  NSE: "India",
  JPX: "Tokyo",
  KSC: "South Korea",
  KLS: "Malaysia",
  SAU: "Saudi Arabia",
  DOH: "Qatar",
  KUW: "Kuwait",
  CAI: "Egypt",
  IST: "Istanbul",
  JNB: "Johannesburg",
};
/** Prices quoted in hundredths or thousandths of a currency. */
const WHOLE = { KWF: "KWD", ZAC: "ZAR", GBX: "GBP" };
const SIZES = ["Mega Cap", "Large Cap", "Mid Cap", "Small Cap", "Micro Cap"];

/** Reads CSV with quoted fields into objects. */
function parseCsv(text) {
  const rows = [];
  let row = [];
  for (const [, quoted, bare, end] of text.matchAll(
    /(?:"((?:[^"]|"")*)"|([^",\r\n]*))(,|\r?\n|$)/g,
  )) {
    row.push(quoted === undefined ? bare : quoted.replaceAll('""', '"'));
    if (end === ",") continue;
    if (row.length > 1) rows.push(row);
    row = [];
  }
  const head = rows.shift();
  return rows.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i]])));
}

async function load(file) {
  const response = await fetch(SOURCE + file);
  if (!response.ok) throw new Error(`${file}: ${response.status}`);
  const text = execFileSync("bunzip2", ["-c"], {
    input: Buffer.from(await response.arrayBuffer()),
    maxBuffer: 2 ** 30,
  }).toString();
  return parseCsv(text).filter((r) => r.delisted !== "True" && r.name.trim());
}

/** The ticker as its exchange writes it, or null for one that would only confuse. */
function tickerOf({ symbol, exchange, name }) {
  if (US.includes(exchange)) {
    if (/\b(Preferred (Stock|Shares?)|Warrants?|Notes due)\b/i.test(name))
      return null;
    // Share classes stay, written as prices are asked for (BRK.B). Preferred shares,
    // warrants and units go, since they all carry the company's own name.
    const match = /^([A-Z0-9]+)(?:-([A-CV]))?$/.exec(symbol);
    return match && (match[2] ? `${match[1]}.${match[2]}` : match[1]);
  }
  const ticker = symbol.replace(/\.[A-Z]+$/, "");
  // London and Milan list foreign shares again, under codes such as 0A3N and 1AAPL.
  const again = { LSE: /^0/, MIL: /^1[A-Z]/ }[exchange];
  return again?.test(ticker) ? null : ticker;
}

/** One line, no longer than a name can be. The source has "3?" where a fund says "3×". */
const tidy = (name) =>
  name
    .replace(/\s+/g, " ")
    .replace(/(\d)\?/g, "$1×")
    .trim()
    .slice(0, 120);

function group(rows, kind, place, market) {
  const exchanges = new Map();
  const seen = new Set();
  for (const row of rows) {
    const ticker = tickerOf(row);
    const currency = WHOLE[row.currency] ?? row.currency;
    if (!ticker || ticker.length > 20 || !/^[A-Z]{3}$/.test(currency)) continue;
    if (market === "us" && currency !== "USD") continue;
    const where = place(row);
    if (seen.has(`${where} ${ticker}`)) continue;
    seen.add(`${where} ${ticker}`);
    const key = `${where} ${currency}`;
    if (!exchanges.has(key))
      exchanges.set(key, { place: where, market, currency, kind, rows: [] });
    exchanges.get(key).rows.push([ticker, tidy(row.name)]);
  }
  return [...exchanges.values()];
}

const [equities, etfs] = await Promise.all([
  load("equities.bz2"),
  load("etfs.bz2"),
]);
const size = (row) => {
  const at = SIZES.indexOf(row.market_cap);
  return at < 0 ? SIZES.length : at;
};
const popular = (row) => {
  const at = POPULAR_ETFS.indexOf(row.symbol);
  return at < 0 ? POPULAR_ETFS.length : at;
};
equities.sort((a, b) => size(a) - size(b));
etfs.sort((a, b) => popular(a) - popular(b));

const us = [
  ...group(
    // Over the counter, only the larger ones: the rest are thousands of tiny companies.
    equities.filter(
      (r) => US.includes(r.exchange) && (r.exchange !== "PNK" || size(r) < 3),
    ),
    "stock",
    () => "US",
    "us",
  ),
  ...group(
    etfs.filter((r) => US.includes(r.exchange)),
    "etf",
    () => "US",
    "us",
  ),
];
const abroad = (r) => WORLD[r.exchange];
const world = [
  ...group(
    equities.filter((r) => abroad(r) && size(r) < SIZES.length),
    "stock",
    abroad,
    "other",
  ),
  ...group(etfs.filter(abroad), "etf", abroad, "other"),
];

for (const [name, list, least] of [
  ["us", us, 8000],
  ["world", world, 15000],
]) {
  const count = list.reduce((all, { rows }) => all + rows.length, 0);
  // A sudden drop means the source has changed shape.
  if (count < least) throw new Error(`Only ${count} found for ${name}.`);
  const text = list.map(({ rows, ...where }) => {
    const lines = rows.map((row) => JSON.stringify(row)).join(",\n");
    return `${JSON.stringify(where).slice(0, -1)},"rows":[\n${lines}\n]}`;
  });
  writeFileSync(
    new URL(`../src/stocks/${name}.json`, import.meta.url),
    `[\n${text.join(",\n")}\n]\n`,
  );
  console.log(`${name}: ${count}`);
}
