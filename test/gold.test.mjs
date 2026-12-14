import test from "node:test";
import assert from "node:assert/strict";
import {
  fineGrams,
  karatRate,
  parseGrams,
  parseMoney,
  portfolio,
  rateFor,
  spotFromUsdPerOunce,
  valuePiece,
} from "../src/gold.ts";

const rates = { spotFilsPerFineGram: 40000, manual: {} }; // AED 400 per fine gram, made up

function piece(overrides) {
  return {
    id: "p1",
    name: "Example bangle",
    type: "bangle",
    karat: 22,
    goldWeightMg: 10000,
    grossWeightMg: null,
    purchaseDate: "2024-01-01",
    purchasedFrom: "",
    pricePaid: 300000,
    makingCharges: 30000,
    stonesValue: null,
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

test("karat purity sets the fine gold and the per-gram rate", () => {
  assert.equal(fineGrams(10000, 22), 9.16);
  assert.equal(fineGrams(1000, 18), 0.75);
  assert.equal(karatRate(40000, 24), 39960);
  assert.equal(karatRate(40000, 21), 35000);
});

test("a hand-entered board rate overrides spot for that karat only", () => {
  const withBoard = { spotFilsPerFineGram: 40000, manual: { 22: 38000 } };
  assert.equal(rateFor(withBoard, 22), 38000);
  assert.equal(rateFor(withBoard, 18), 30000);
});

test("a piece is valued on its gold weight plus any stones estimate", () => {
  const v = valuePiece(piece({}), rates);
  assert.equal(v.value, 366400); // 10 g x 366.40
  assert.equal(v.cost, 300000);
  assert.equal(v.gain, 66400);
  assert.ok(Math.abs(v.gainRatio - 0.2213) < 0.0001);
  const withStones = valuePiece(piece({ stonesValue: 50000 }), rates);
  assert.equal(withStones.value, 416400);
});

test("a gift has no gain ratio or break-even rate", () => {
  const v = valuePiece(piece({ pricePaid: 0 }), rates);
  assert.equal(v.gainRatio, null);
  assert.equal(v.breakEvenSpot, null);
});

test("break-even is the fine-gold rate where gold value meets cost", () => {
  const v = valuePiece(piece({}), rates);
  // 300000 fils / 9.16 fine grams
  assert.equal(v.breakEvenSpot, 32751);
  const atBreakEven = valuePiece(piece({}), {
    spotFilsPerFineGram: v.breakEvenSpot,
    manual: {},
  });
  assert.ok(Math.abs(atBreakEven.gain) < 100);
});

test("the portfolio counts owned pieces, and sold pieces only as realized", () => {
  const p = portfolio(
    [
      piece({ id: "a" }),
      piece({
        id: "b",
        karat: 18,
        goldWeightMg: 5000,
        pricePaid: 120000,
        makingCharges: null,
      }),
      piece({ id: "c", status: "sold", soldPrice: 350000 }),
      piece({ id: "d", status: "gifted" }),
    ],
    rates,
  );
  assert.equal(p.count, 2);
  assert.equal(p.value, 366400 + 150000);
  assert.equal(p.cost, 420000);
  assert.equal(p.makingCharges, 30000);
  assert.deepEqual(
    p.byKarat.map((k) => [k.karat, k.weightMg, k.count]),
    [
      [22, 10000, 1],
      [18, 5000, 1],
    ],
  );
  assert.deepEqual(p.realized, {
    count: 1,
    proceeds: 350000,
    cost: 300000,
    gain: 50000,
  });
});

test("an empty portfolio is all zeros", () => {
  const p = portfolio([], rates);
  assert.equal(p.value, 0);
  assert.equal(p.gainRatio, null);
  assert.equal(p.breakEvenSpot, null);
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
  assert.equal(spotFromUsdPerOunce(2000), 23615);
});

test("a karat with no live price and no entered rate stays unvalued", () => {
  const onlyBoard = { spotFilsPerFineGram: null, manual: { 22: 38000 } };
  assert.equal(rateFor(onlyBoard, 22), 38000);
  assert.equal(rateFor(onlyBoard, 18), null);
  assert.equal(valuePiece(piece({ karat: 18 }), onlyBoard), null);
  assert.notEqual(valuePiece(piece({ karat: 22 }), onlyBoard), null);
});

test("the portfolio leaves pieces without a rate out of value, cost and gain", () => {
  const onlyBoard = { spotFilsPerFineGram: null, manual: { 22: 38000 } };
  const p = portfolio(
    [
      piece({ id: "a", karat: 22, goldWeightMg: 10000, pricePaid: 300000 }),
      piece({ id: "b", karat: 18, goldWeightMg: 5000, pricePaid: 200000 }),
    ],
    onlyBoard,
  );
  assert.equal(p.count, 2);
  assert.equal(p.unpriced, 1);
  assert.deepEqual(p.missingKarats, [18]);
  assert.equal(p.value, 380000);
  assert.equal(p.cost, 300000);
  assert.equal(p.gain, 80000);
  assert.equal(p.byKarat.find((k) => k.karat === 18).value, null);
  assert.equal(p.byKarat.find((k) => k.karat === 18).count, 1);
});
