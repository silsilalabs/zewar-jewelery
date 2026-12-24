import test from "node:test";
import assert from "node:assert/strict";
import { sharedInvestments, sharedKinds } from "../src/sifrSummary.ts";

const entry = (type, over = {}) => ({
  id: `${type}-1`,
  holding_id: "h1",
  type,
  entry_date: "2026-01-05",
  units_e8: 10 * 1e8,
  price_e6: 20 * 1e6,
  amount_e6: null,
  fee_e6: 0,
  rate_e6: 3672500,
  created_at: "2026-01-05T10:00:00Z",
  ...over,
});

const row = (over = {}) => ({
  id: "h1",
  kind: "etf",
  name: "Example World ETF",
  ticker: "EXMP",
  market: "us",
  currency: "USD",
  broker: "Example Broker",
  price_e6: 25 * 1e6,
  price_at: "2026-02-01T10:00:00Z",
  price_source: "typed",
  rate_e6: 3672500,
  notes: "private",
  property_use: null,
  created_at: "2026-01-05T10:00:00Z",
  updated_at: "2026-01-05T10:00:00Z",
  entries: [entry("buy")],
  ...over,
});

test("a link shares only the kinds that are on", () => {
  const off = { jewellery: true, investments: false, property: false };
  assert.deepEqual(sharedKinds(off), []);
  assert.deepEqual(sharedKinds({ ...off, investments: true }), [
    "stock",
    "etf",
  ]);
  assert.deepEqual(sharedKinds({ ...off, property: true }), ["property"]);
});

test("a holding goes over as its name, value and cost in dirhams, and nothing else", () => {
  assert.deepEqual(sharedInvestments([row()]), [
    {
      id: "h1",
      kind: "etf",
      name: "Example World ETF",
      valueFils: 91813,
      costFils: 73450,
      priceAt: "2026-02-01T10:00:00Z",
    },
  ]);
});

test("only the units still held count, and a sold holding is left out", () => {
  const half = entry("sell", {
    entry_date: "2026-01-10",
    units_e8: 5 * 1e8,
  });
  const [left] = sharedInvestments([row({ entries: [entry("buy"), half] })]);
  assert.equal(left.costFils, 36725);
  const all = { ...half, units_e8: 10 * 1e8 };
  assert.deepEqual(
    sharedInvestments([row({ entries: [entry("buy"), all] })]),
    [],
  );
});

test("a holding without a price has no value, rather than a value of nothing", () => {
  const [shared] = sharedInvestments([row({ price_e6: null, price_at: null })]);
  assert.equal(shared.valueFils, null);
  assert.equal(shared.costFils, 73450);
});

test("a holding that can't be read stops the summary, so Sifr doesn't take it as sold", () => {
  assert.throws(() => sharedInvestments([row({ entries: [entry("split")] })]));
});
