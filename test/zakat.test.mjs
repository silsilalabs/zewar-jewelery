import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_ZAKAT_SETTINGS,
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

const gold = { nisab: "gold", includeJewellery: true };
const silver = { nisab: "silver", includeJewellery: true };

test("the gold nisab is 85 g of fine gold at today's price", () => {
  const z = zakatEstimate([], rates, gold);
  assert.equal(z.nisabValue, 85 * 40000);
  assert.equal(z.reachesNisab, false);
  assert.equal(z.due, 0);
});

test("the silver nisab is 595 g of fine silver at today's price", () => {
  const z = zakatEstimate([], rates, silver);
  assert.equal(z.nisabValue, 595 * 400);
});

test("below the nisab nothing is due; at or above it, 2.5% of the total", () => {
  const small = zakatEstimate([piece({})], rates, gold); // AED 3,664
  assert.equal(small.total, 366400);
  assert.equal(small.reachesNisab, false);
  assert.equal(small.due, 0);
  const big = zakatEstimate(
    [piece({ type: "bar", fineness: 999, weightMg: 100000 })],
    rates,
    gold,
  );
  assert.equal(big.total, 3996000);
  assert.equal(big.reachesNisab, true);
  assert.equal(big.due, 99900);
});

test("the silver standard can make the same gold reach the nisab", () => {
  const z = zakatEstimate([piece({})], rates, silver);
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
    rates,
    { nisab: "gold", includeJewellery: false },
  );
  assert.equal(z.excludedJewellery, 1);
  assert.equal(z.lines[0].count, 1);
  assert.equal(z.total, 399600);
});

test("jewellery kept as savings still counts when worn jewellery is left out", () => {
  const z = zakatEstimate(
    [piece({ id: "a" }), piece({ id: "b", heldAsSavings: true })],
    rates,
    { nisab: "gold", includeJewellery: false },
  );
  assert.equal(z.excludedJewellery, 1);
  assert.equal(z.lines[0].count, 1);
});

test("pieces without a rate are left out and counted, and a missing nisab price gives no answer", () => {
  const z = zakatEstimate(
    [piece({ metal: "silver", fineness: 925 })],
    { spot: { gold: 40000 }, manual: {} },
    silver,
  );
  assert.equal(z.unpriced, 1);
  assert.equal(z.nisabValue, null);
  assert.equal(z.reachesNisab, null);
  assert.equal(z.due, null);
});

test("an entered 24K rate stands in for a missing live gold price", () => {
  const z = zakatEstimate(
    [],
    { spot: {}, manual: { "gold-999": 39960 } },
    gold,
  );
  assert.equal(z.nisabRate, 40000);
});

test("stored settings fall back to the defaults when they're unreadable", () => {
  assert.deepEqual(readZakatSettings(null), DEFAULT_ZAKAT_SETTINGS);
  assert.deepEqual(
    readZakatSettings({ nisab: "copper", includeJewellery: 1 }),
    DEFAULT_ZAKAT_SETTINGS,
  );
  assert.deepEqual(
    readZakatSettings({ nisab: "silver", includeJewellery: false }),
    {
      nisab: "silver",
      includeJewellery: false,
    },
  );
});
