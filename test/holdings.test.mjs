import test from "node:test";
import assert from "node:assert/strict";
import { demoHoldings } from "../src/demo.ts";
import {
  blankHolding,
  decimalText,
  entriesProblem,
  formatPrice,
  holdingTotals,
  matchesHolding,
  normalizeHolding,
  parseDecimal,
  positionOf,
  propertyEntryTypes,
  valueHolding,
} from "../src/holdings.ts";
import { createMemoryHoldings } from "../src/holdingStore.ts";
import { entryToRow, holdingToRow, rowToHolding } from "../src/holdingRows.ts";

const now = new Date("2026-12-24T08:00:00Z");
const USD = 3_672_500;
let n = 0;

/** An entry written the way a person would say it: units, price of one, fee. */
function entry(type, date, units, price, fee = 0, over = {}) {
  n += 1;
  const paid = type === "dividend" || type === "cost";
  return {
    id: `e${n}`,
    type,
    date,
    units: paid ? null : Math.round(units * 1e8),
    price: paid ? null : Math.round(price * 1e6),
    amount: paid ? Math.round(price * 1e6) : null,
    fee: Math.round(fee * 1e6),
    rate: 1_000_000,
    created: now.toISOString(),
    ...over,
  };
}

function holding(entries, price, over = {}) {
  return {
    ...blankHolding(now),
    name: "Test",
    market: "uae",
    currency: "AED",
    rate: 1_000_000,
    price: price === null ? null : Math.round(price * 1e6),
    priceAt: price === null ? null : now.toISOString(),
    entries,
    ...over,
  };
}

// The example in the plan: two buys, a sale and a dividend.
const EXAMPLE = [
  entry("buy", "2024-01-01", 10, 100, 5),
  entry("buy", "2024-02-01", 10, 120, 5),
  entry("sell", "2024-03-01", 5, 130, 5),
  entry("dividend", "2024-04-01", 0, 20),
];

test("the plan's example: 217.50 held, 92.50 sold, 20 income, 330 in all", () => {
  const v = valueHolding(holding(EXAMPLE, 125));
  assert.equal(v.units, 15e8);
  assert.equal(v.cost, 165750);
  assert.equal(v.value, 187500);
  assert.equal(v.gain, 21750);
  assert.equal(v.realized, 9250);
  assert.equal(v.income, 2000);
  assert.equal(v.profit, 33000);
  assert.equal(v.profitRatio, 33000 / 221000);
});

test("entries count by date, whatever order they were added in", () => {
  assert.deepEqual(positionOf([...EXAMPLE].reverse()), positionOf(EXAMPLE));
});

test("dollars convert at each entry's own rate, so currency moves count", () => {
  const usd = [entry("buy", "2024-01-01", 10, 100, 0, { rate: USD })];
  assert.equal(
    valueHolding(holding(usd, 100, { currency: "USD", rate: USD })).profit,
    0,
  );
  // Bought at 4 dirhams a euro, worth 4.5 now, with the share price unchanged.
  const eur = [entry("buy", "2024-01-01", 10, 100, 0, { rate: 4_000_000 })];
  const v = valueHolding(
    holding(eur, 100, { currency: "EUR", rate: 4_500_000 }),
  );
  assert.equal(v.cost, 400000);
  assert.equal(v.gain, 50000);
});

test("selling everything leaves no cost behind, even with fractions", () => {
  const v = valueHolding(
    holding(
      [
        entry("buy", "2024-01-01", 0.3333, 99.99, 0.01),
        entry("buy", "2024-01-02", 0.6667, 101.37, 0.01),
        entry("sell", "2024-02-01", 0.41, 110),
        entry("sell", "2024-02-02", 0.59, 90),
      ],
      null,
    ),
  );
  assert.equal(v.units, 0);
  assert.equal(v.cost, 0);
  assert.equal(v.soldCost, v.bought);
  assert.equal(v.value, 0);
  assert.equal(v.profit, v.proceeds - v.bought);
});

test("bonus shares at no price spread the cost over more units", () => {
  const v = valueHolding(
    holding(
      [entry("buy", "2024-01-01", 10, 100), entry("buy", "2024-06-01", 10, 0)],
      55,
    ),
  );
  assert.equal(v.cost, 100000);
  assert.equal(v.value, 110000);
});

test("a sale of more than was held that day is caught", () => {
  assert.equal(entriesProblem(EXAMPLE), null);
  const early = entry("sell", "2023-12-31", 1, 100);
  assert.match(entriesProblem([...EXAMPLE, early]), /2023-12-31/);
  // Buying and selling on one day is fine, whichever was typed first.
  assert.equal(
    entriesProblem([
      entry("sell", "2024-01-01", 5, 100),
      entry("buy", "2024-01-01", 5, 90),
    ]),
    null,
  );
});

test("a holding with no price is counted apart, but its sales and dividends still count", () => {
  const totals = holdingTotals([
    holding(EXAMPLE, 125),
    holding(EXAMPLE, null, { kind: "etf" }),
    holding(
      [entry("buy", "2024-01-01", 1, 10), entry("sell", "2024-01-02", 1, 15)],
      null,
    ),
  ]);
  assert.equal(totals.count, 2);
  assert.equal(totals.unpriced, 1);
  assert.equal(totals.value, 187500);
  assert.equal(totals.cost, 165750);
  assert.equal(totals.realized, 9250 * 2 + 500);
  assert.equal(totals.income, 4000);
  assert.deepEqual(
    totals.byKind.map((k) => [k.kind, k.count, k.unpriced]),
    [
      ["stock", 1, 0],
      ["etf", 1, 1],
    ],
  );
});

test("numbers people type are read exactly or refused", () => {
  assert.equal(parseDecimal("1,250.5", 6), 1250500000);
  assert.equal(parseDecimal("0.00000001", 8), 1);
  assert.equal(parseDecimal(".5", 6), 500000);
  assert.equal(parseDecimal("12.", 6), 12000000);
  assert.equal(parseDecimal("1.1000000", 6), 1100000);
  for (const bad of ["", ".", "-1", "1e5", "abc", "0.0000001", "99999999999"])
    assert.equal(parseDecimal(bad, 6), null, bad);
  for (const text of ["0", "0.000001", "12.505", "100", "1250.5"])
    assert.equal(decimalText(parseDecimal(text, 6), 6), text);
  assert.match(formatPrice(2_345_000, "AED"), /2\.345/);
});

test("the demo's investments are valid and add up", () => {
  const holdings = demoHoldings(now);
  for (const h of holdings) {
    assert.deepEqual(normalizeHolding(h), h, h.name);
    assert.equal(entriesProblem(h.entries), null, h.name);
  }
  assert.deepEqual(
    new Set(holdings.map((h) => h.kind)),
    new Set(["stock", "etf", "property"]),
  );
  assert.ok(matchesHolding(holdings[0], "blbd"));
  assert.ok(!matchesHolding(holdings[0], "nothing like it"));
});

test("a holding survives the trip to rows and back", () => {
  const demo = demoHoldings(now);
  for (const h of [...demo, { ...demo[0], includeInSifr: false }]) {
    const back = rowToHolding({
      ...holdingToRow(h),
      created_at: h.created,
      updated_at: h.updated,
      entries: h.entries.map((e) => entryToRow(h.id, e)),
    });
    assert.deepEqual(back, h);
  }
});

test("an unreadable entry drops the holding rather than showing a wrong profit", () => {
  const [h] = demoHoldings(now);
  const broken = { ...h.entries[0], units: null };
  assert.equal(normalizeHolding({ ...h, entries: [broken] }), null);
  assert.equal(normalizeHolding({ ...h, currency: "usd" }), null);
  // Dollars always use the fixed rate, whatever was stored.
  assert.equal(normalizeHolding({ ...h, rate: 1 }).rate, USD);
});

test("saving a holding in memory leaves its entries alone", async () => {
  const [h] = demoHoldings(now);
  const store = createMemoryHoldings([h]);
  await store.save({ ...h, name: "Renamed", entries: [] });
  await store.removeEntry(h.id, h.entries[0].id);
  const [back] = await store.list();
  assert.equal(back.name, "Renamed");
  assert.equal(back.entries.length, h.entries.length - 1);
});

test("free shares count as bought and sold, though nothing was paid", () => {
  const free = entry("buy", "2024-01-01", 10, 0);
  const held = valueHolding(holding([free], 5));
  assert.equal(held.bought, 0);
  assert.equal(held.hasBought, true);
  assert.equal(held.hasSold, false);
  assert.ok(held.gain > 0);
  const sold = valueHolding(
    holding([free, entry("sell", "2024-02-01", 10, 5)], null),
  );
  assert.equal(sold.soldCost, 0);
  assert.equal(sold.hasSold, true);
  assert.ok(sold.profit > 0);
  assert.equal(valueHolding(holding([], 5)).hasBought, false);
});

test("a property's costs add to what was paid, and rent to its profit", () => {
  const records = [
    entry("buy", "2023-05-02", 1, 400000, 20000),
    entry("cost", "2023-06-20", 0, 30000),
    entry("dividend", "2024-06-30", 0, 32000, 2000),
  ];
  const home = (entries, price) =>
    holding(entries, price, { kind: "property", use: "rent" });
  const v = valueHolding(home(records, 500000));
  assert.equal(v.cost, 45000000);
  assert.equal(v.gain, 5000000);
  assert.equal(v.income, 3000000);
  assert.equal(v.profit, 8000000);
  assert.equal(holdingTotals([home(records, 500000)]).rents, true);

  const sale = entry("sell", "2025-01-01", 1, 500000, 10000);
  const sold = valueHolding(home([...records, sale], null));
  assert.equal(sold.profit, 7000000);
  // A bill that arrives after the sale comes off the profit from it.
  const late = entry("cost", "2025-02-01", 0, 1000);
  const after = valueHolding(home([...records, sale, late], null));
  assert.equal(after.profit, 6900000);
  assert.equal(after.realized, sold.realized - 100000);
});

test("a property is bought once and sold once, whole", () => {
  const buy = entry("buy", "2023-01-01", 1, 1);
  const sell = entry("sell", "2024-01-01", 1, 1);
  assert.deepEqual(propertyEntryTypes([]), ["buy"]);
  assert.deepEqual(propertyEntryTypes([buy]), ["cost", "dividend", "sell"]);
  assert.deepEqual(propertyEntryTypes([buy, sell]), ["cost", "dividend"]);
});

test("a property keeps what it's for in the account, and other kinds have none", () => {
  const property = holding([], null, { kind: "property", use: "resale" });
  const row = holdingToRow(property);
  assert.equal(row.property_use, "resale");
  const stored = { ...row, created_at: "", updated_at: "", entries: [] };
  assert.equal(rowToHolding(stored).use, "resale");
  assert.equal(rowToHolding({ ...stored, property_use: "yacht" }).use, "home");
  assert.equal(rowToHolding({ ...stored, kind: "stock" }).use, null);
});
