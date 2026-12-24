import test from "node:test";
import assert from "node:assert/strict";
import { blankHolding } from "../src/holdings.ts";
import {
  DEFAULT_ZAKAT_SETTINGS,
  ZAKAT_GROUPS,
  readZakatSettings,
  zakatEstimate,
} from "../src/zakat.ts";

// Made-up prices, in fils per gram of fine metal.
const rates = { spot: { gold: 40000, silver: 400 }, manual: {} };

function piece(overrides) {
  return {
    id: "p",
    name: "Example",
    type: "bangle",
    metal: "gold",
    fineness: 916,
    weightMg: 10000,
    grossWeightMg: null,
    purchaseDate: null,
    purchasedFrom: "",
    pricePaid: 0,
    makingCharges: null,
    stonesValue: null,
    mint: "",
    serial: "",
    heldAsSavings: false,
    condition: "good",
    status: "owned",
    soldDate: null,
    soldPrice: null,
    notes: "",
    tags: [],
    photoIds: [],
    created: "2024-01-01T00:00:00Z",
    updated: "2024-01-01T00:00:00Z",
    ...overrides,
  };
}

const all = { jewellery: true, savings: true, stocks: true, property: true };
const none = {
  jewellery: false,
  savings: false,
  stocks: false,
  property: false,
};
const gold = { nisab: "gold", include: all, shares: "full" };
const silver = { ...gold, nisab: "silver" };
const unworn = { ...gold, include: { ...all, jewellery: false } };

/** An investment of one unit worth this many dirhams. */
function holding(kind, dirhams, over = {}) {
  return {
    ...blankHolding(new Date(0)),
    kind,
    currency: "AED",
    rate: 1_000_000,
    price: dirhams === null ? null : dirhams * 1e6,
    priceAt: dirhams === null ? null : "2026-01-01T00:00:00Z",
    entries: [
      {
        id: "e",
        type: "buy",
        date: "2025-01-01",
        units: 1e8,
        price: 1e6,
        amount: null,
        fee: 0,
        rate: 1_000_000,
        created: "2025-01-01T00:00:00Z",
      },
    ],
    ...over,
  };
}

test("the gold nisab is 85 g of fine gold at today's price", () => {
  const z = zakatEstimate([], [], rates, gold);
  assert.equal(z.nisabValue, 85 * 40000);
  assert.equal(z.reachesNisab, false);
  assert.equal(z.due, 0);
});

test("the silver nisab is 595 g of fine silver at today's price", () => {
  const z = zakatEstimate([], [], rates, silver);
  assert.equal(z.nisabValue, 595 * 400);
});

test("below the nisab nothing is due; at or above it, 2.5% of the total", () => {
  const small = zakatEstimate([piece({})], [], rates, gold); // AED 3,664
  assert.equal(small.total, 366400);
  assert.equal(small.reachesNisab, false);
  assert.equal(small.due, 0);
  const big = zakatEstimate(
    [piece({ type: "bar", fineness: 999, weightMg: 100000 })],
    [],
    rates,
    gold,
  );
  assert.equal(big.total, 3996000);
  assert.equal(big.reachesNisab, true);
  assert.equal(big.due, 99900);
});

test("the silver standard can make the same gold reach the nisab", () => {
  const z = zakatEstimate([piece({})], [], rates, silver);
  assert.equal(z.reachesNisab, true); // AED 3,664 against AED 2,380
  assert.equal(z.due, 9160);
});

test("gold and silver add up; platinum, sold pieces and stones don't count", () => {
  const z = zakatEstimate(
    [
      piece({ id: "a", stonesValue: 500000 }),
      piece({ id: "b", metal: "silver", fineness: 925, weightMg: 20000 }),
      piece({ id: "c", metal: "platinum", fineness: 950 }),
      piece({ id: "d", status: "sold", soldPrice: 1 }),
    ],
    [],
    rates,
    silver,
  );
  assert.deepEqual(
    z.lines.map((l) => [l.metal, l.count, l.value]),
    [
      ["gold", 1, 366400],
      ["silver", 1, 7400],
    ],
  );
  assert.equal(z.total, 373800);
});

test("worn jewellery can be left out, keeping coins and bars", () => {
  const z = zakatEstimate(
    [piece({ id: "a" }), piece({ id: "b", type: "coin", fineness: 999 })],
    [],
    rates,
    unworn,
  );
  assert.equal(z.groups.jewellery.count, 1);
  assert.equal(z.lines[0].count, 1);
  assert.equal(z.total, 399600);
});

test("jewellery kept as savings still counts when worn jewellery is left out", () => {
  const z = zakatEstimate(
    [piece({ id: "a" }), piece({ id: "b", heldAsSavings: true })],
    [],
    rates,
    unworn,
  );
  assert.equal(z.groups.jewellery.count, 1);
  assert.equal(z.lines[0].count, 1);
});

test("pieces without a rate are left out and counted, and a missing nisab price gives no answer", () => {
  const z = zakatEstimate(
    [piece({ metal: "silver", fineness: 925 })],
    [],
    { spot: { gold: 40000 }, manual: {} },
    silver,
  );
  assert.equal(z.groups.jewellery.unpriced, 1);
  assert.equal(z.nisabValue, null);
  assert.equal(z.reachesNisab, null);
  assert.equal(z.due, null);
});

test("an entered 24K rate stands in for a missing live gold price", () => {
  const z = zakatEstimate(
    [],
    [],
    { spot: {}, manual: { "gold-999": 39960 } },
    gold,
  );
  assert.equal(z.nisabRate, 40000);
});

test("stored settings fall back to the defaults when they're unreadable", () => {
  assert.deepEqual(readZakatSettings(null), DEFAULT_ZAKAT_SETTINGS);
  assert.deepEqual(
    readZakatSettings({
      nisab: "copper",
      include: { stocks: "no" },
      shares: 3,
    }),
    DEFAULT_ZAKAT_SETTINGS,
  );
  const chosen = {
    nisab: "silver",
    include: { ...all, property: false },
    shares: "long-term",
  };
  assert.deepEqual(readZakatSettings(chosen), chosen);
});

test("a choice to leave worn jewellery out survives from before there were groups", () => {
  assert.deepEqual(
    readZakatSettings({ nisab: "silver", includeJewellery: false }),
    { nisab: "silver", include: { ...all, jewellery: false }, shares: "full" },
  );
});

test("every mix of groups adds up only what's switched on", () => {
  const pieces = [
    piece({ id: "worn", fineness: 1000, weightMg: 1000 }), // AED 400
    piece({ id: "bar", type: "bar", fineness: 1000, weightMg: 2000 }), // AED 800
  ];
  const holdings = [
    holding("stock", 1000),
    holding("etf", 3000),
    holding("property", 700000, { use: "resale" }),
  ];
  const worth = {
    jewellery: 40000,
    savings: 80000,
    stocks: 400000,
    property: 70000000,
  };
  for (let mix = 0; mix < 2 ** ZAKAT_GROUPS.length; mix += 1) {
    const include = { ...none };
    let expected = 0;
    ZAKAT_GROUPS.forEach((group, i) => {
      if (!(mix & (1 << i))) return;
      include[group] = true;
      expected += worth[group];
    });
    const z = zakatEstimate(pieces, holdings, rates, { ...gold, include });
    assert.equal(z.total, expected, JSON.stringify(include));
    // Every group's worth is known, so each switch can show it.
    for (const group of ZAKAT_GROUPS)
      assert.equal(z.groups[group].value, worth[group]);
  }
});

test("shares kept long term can count for a quarter of their value", () => {
  const z = zakatEstimate([], [holding("stock", 1000)], rates, {
    ...gold,
    shares: "long-term",
  });
  assert.equal(z.total, 25000);
});

test("only property meant for resale counts, and sold or unpriced holdings don't", () => {
  const z = zakatEstimate(
    [],
    [
      holding("property", 500, { use: "home" }),
      holding("property", 500, { use: "rent" }),
      holding("property", null, { use: "resale" }),
      holding("stock", null),
      holding("stock", 900, { entries: [] }),
    ],
    rates,
    gold,
  );
  assert.equal(z.total, 0);
  assert.equal(z.otherProperty, 2);
  assert.equal(z.groups.property.unpriced, 1);
  assert.equal(z.groups.stocks.unpriced, 1);
});
