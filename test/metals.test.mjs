import test from "node:test";
import assert from "node:assert/strict";
import {
  filsPerGramFromUsdPerOunce,
  fineGrams,
  isStandard,
  parseGrams,
  parseMoney,
  portfolio,
  purityLabel,
  purityRate,
  rateFor,
  standardName,
  valuePiece,
} from "../src/metals.ts";

// Made-up prices, in fils per gram of fine metal.
const rates = {
  spot: { gold: 40000, silver: 400, platinum: 12000 },
  manual: {},
};

function piece(overrides) {
  return {
    id: "p1",
    name: "Example bangle",
    type: "bangle",
    metal: "gold",
    fineness: 916,
    weightMg: 10000,
    grossWeightMg: null,
    purchaseDate: "2024-01-01",
    purchasedFrom: "",
    pricePaid: 300000,
    makingCharges: 30000,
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

test("fineness sets the fine metal and the per-gram rate", () => {
  assert.equal(fineGrams(10000, 916), 9.16);
  assert.equal(fineGrams(1000, 750), 0.75);
  assert.equal(purityRate(40000, 999), 39960);
  assert.equal(purityRate(40000, 875), 35000);
  assert.equal(purityRate(400, 925), 370);
});

test("each metal has its own purities and names", () => {
  assert.equal(isStandard("gold", 916), true);
  assert.equal(isStandard("gold", 925), false);
  assert.equal(isStandard("silver", 925), true);
  assert.equal(isStandard("platinum", 950), true);
  assert.equal(isStandard("palladium", 916), false);
  assert.equal(purityLabel("gold", 916), "22K");
  assert.equal(standardName("gold", 750), "18K gold");
  assert.match(standardName("silver", 925), /silver/i);
});

test("an entered rate overrides the live price for that metal and purity only", () => {
  const withBoard = { ...rates, manual: { "gold-916": 38000 } };
  assert.equal(rateFor(withBoard, "gold", 916), 38000);
  assert.equal(rateFor(withBoard, "gold", 750), 30000);
  assert.equal(rateFor(withBoard, "silver", 925), 370);
});

test("a metal with no live price and no entered rate stays unvalued", () => {
  assert.equal(rateFor(rates, "palladium", 999), null);
  assert.equal(
    valuePiece(piece({ metal: "palladium", fineness: 999 }), rates),
    null,
  );
});

test("a piece is valued on its metal weight plus any stones estimate", () => {
  const v = valuePiece(piece({}), rates);
  assert.equal(v.value, 366400); // 10 g x 366.40
  assert.equal(v.cost, 300000);
  assert.equal(v.gain, 66400);
  assert.ok(Math.abs(v.gainRatio - 0.2213) < 0.0001);
  assert.equal(valuePiece(piece({ stonesValue: 50000 }), rates).value, 416400);
});

test("silver and platinum value the same way as gold", () => {
  const ring = piece({ metal: "silver", fineness: 925, weightMg: 20000 });
  assert.equal(valuePiece(ring, rates).value, 7400); // 20 g x 3.70
  const bar = piece({
    type: "bar",
    metal: "platinum",
    fineness: 999,
    weightMg: 31103,
    makingCharges: null,
  });
  assert.equal(valuePiece(bar, rates).value, Math.round(31.103 * 11988));
});

test("a gift has no gain ratio or break-even rate", () => {
  const v = valuePiece(piece({ pricePaid: 0 }), rates);
  assert.equal(v.gainRatio, null);
  assert.equal(v.breakEvenSpot, null);
});

test("break-even is the fine-metal rate where the value meets the cost", () => {
  const v = valuePiece(piece({}), rates);
  assert.equal(v.breakEvenSpot, 32751); // 300000 fils / 9.16 fine grams
  const atBreakEven = valuePiece(piece({}), {
    spot: { gold: v.breakEvenSpot },
    manual: {},
  });
  assert.ok(Math.abs(atBreakEven.gain) < 100);
});

test("the portfolio counts owned pieces by metal, and sold pieces only as realized", () => {
  const p = portfolio(
    [
      piece({ id: "a" }),
      piece({
        id: "b",
        fineness: 750,
        weightMg: 5000,
        pricePaid: 120000,
        makingCharges: null,
      }),
      piece({
        id: "s",
        metal: "silver",
        fineness: 925,
        weightMg: 20000,
        pricePaid: 5000,
        makingCharges: null,
      }),
      piece({ id: "c", status: "sold", soldPrice: 350000 }),
      piece({ id: "d", status: "gifted" }),
    ],
    rates,
  );
  assert.equal(p.count, 3);
  assert.equal(p.value, 366400 + 150000 + 7400);
  assert.equal(p.cost, 425000);
  assert.equal(p.makingCharges, 30000);
  assert.deepEqual(
    p.byMetal.map((m) => [m.metal, m.count, m.value]),
    [
      ["gold", 2, 516400],
      ["silver", 1, 7400],
    ],
  );
  assert.deepEqual(
    p.byStandard.map((k) => [k.metal, k.fineness, k.weightMg, k.count]),
    [
      ["gold", 916, 10000, 1],
      ["gold", 750, 5000, 1],
      ["silver", 925, 20000, 1],
    ],
  );
  assert.equal(p.breakEven, null); // two metals have no single break-even price
  assert.deepEqual(p.realized, {
    count: 1,
    proceeds: 350000,
    cost: 300000,
    gain: 50000,
  });
});

test("one priced metal gets a break-even price", () => {
  const p = portfolio([piece({})], rates);
  assert.deepEqual(p.breakEven, { metal: "gold", filsPerFineGram: 32751 });
});

test("an empty portfolio is all zeros", () => {
  const p = portfolio([], rates);
  assert.equal(p.value, 0);
  assert.equal(p.gainRatio, null);
  assert.equal(p.breakEven, null);
});

test("the portfolio leaves pieces without a rate out of value, cost and gain", () => {
  const onlyBoard = { spot: {}, manual: { "gold-916": 38000 } };
  const p = portfolio(
    [
      piece({ id: "a", weightMg: 10000, pricePaid: 300000 }),
      piece({ id: "b", fineness: 750, weightMg: 5000, pricePaid: 200000 }),
    ],
    onlyBoard,
  );
  assert.equal(p.count, 2);
  assert.equal(p.unpriced, 1);
  assert.deepEqual(p.missing, ["18K gold"]);
  assert.equal(p.value, 380000);
  assert.equal(p.cost, 300000);
  assert.equal(p.gain, 80000);
  const k18 = p.byStandard.find((k) => k.fineness === 750);
  assert.equal(k18.value, null);
  assert.equal(k18.count, 1);
});

test("weights and money parse from what people type", () => {
  assert.equal(parseGrams("12.345"), 12345);
  assert.equal(parseGrams("1,000"), 1000000);
  assert.equal(parseGrams("0"), null);
  assert.equal(parseGrams("1.2345"), null);
  assert.equal(parseGrams("abc"), null);
  assert.equal(parseMoney("1,250.50"), 125050);
  assert.equal(parseMoney("0"), 0);
  assert.equal(parseMoney(""), null);
  assert.equal(parseMoney("-5"), null);
});

test("a dollar-per-ounce price converts at the dirham peg", () => {
  // USD 2,000/oz x 3.6725 / 31.1034768 g = AED 236.15/g
  assert.equal(filsPerGramFromUsdPerOunce(2000), 23615);
});

test("a metal without a price still shows its weight", () => {
  const p = portfolio(
    [piece({ metal: "palladium", fineness: 950, weightMg: 10000 })],
    rates,
  );
  assert.equal(p.byMetal[0].fineGrams, 9.5);
  assert.equal(p.byMetal[0].unpriced, 1);
  assert.equal(p.byMetal[0].value, 0);
  assert.equal(p.fineGrams, 0);
});
