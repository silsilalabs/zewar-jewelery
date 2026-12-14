import test from "node:test";
import assert from "node:assert/strict";
import { isFresh, mergeSpot, parseChart, parseSpot } from "../src/prices.ts";

const now = new Date("2026-01-05T10:00:00Z");

test("an AED-per-gram price is used as it is", () => {
  const spot = parseSpot(
    {
      xau: { price: 312.456, currency: "AED", unit: "gram" },
      data_state: { status: "fresh", as_of: "2026-01-05T09:58:00Z" },
    },
    now,
  );
  assert.equal(spot.filsPerFineGram.gold, 31246);
  assert.equal(spot.asOf, "2026-01-05T09:58:00Z");
  assert.equal(spot.stale, false);
});

test("without an AED price, the dollar price converts at the peg", () => {
  const spot = parseSpot({ spot_usd_oz: 2000 }, now);
  assert.equal(spot.filsPerFineGram.gold, 23615);
  assert.equal(spot.asOf, now.toISOString());
});

test("a stale flag is kept and an unavailable or absurd price is refused", () => {
  assert.equal(
    parseSpot(
      { xau: { price: 300, currency: "AED", unit: "gram" }, stale: true },
      now,
    ).stale,
    true,
  );
  assert.equal(
    parseSpot(
      {
        xau: { price: 300, currency: "AED", unit: "gram" },
        data_state: { status: "unavailable" },
      },
      now,
    ),
    null,
  );
  assert.equal(
    parseSpot({ xau: { price: 3, currency: "AED", unit: "gram" } }, now),
    null,
  );
  assert.equal(parseSpot(null, now), null);
  assert.equal(
    parseSpot({ xau: { price: 300, currency: "USD", unit: "oz" } }, now),
    null,
  );
});

test("a fetched price is reused for fifteen minutes", () => {
  const spot = parseSpot({ spot_usd_oz: 2000 }, now);
  assert.equal(isFresh(spot, new Date("2026-01-05T10:14:00Z")), true);
  assert.equal(isFresh(spot, new Date("2026-01-05T10:16:00Z")), false);
  assert.equal(isFresh(null, now), false);
});

test("silver comes from the same reply when it has one", () => {
  const spot = parseSpot(
    {
      xau: { price: 312.456, currency: "AED", unit: "gram" },
      silver_usd_oz: 30,
    },
    now,
  );
  // USD 30/oz x 3.6725 / 31.1034768 g = AED 3.54/g
  assert.equal(spot.filsPerFineGram.silver, 354);
  const noSilver = parseSpot({ spot_usd_oz: 2000, silver_usd_oz: 0 }, now);
  assert.equal(noSilver.filsPerFineGram.silver, undefined);
});

test("platinum and palladium use the last daily close", () => {
  const body = {
    currency: "USD",
    points: [
      { t: 1, c: 1200 },
      { t: 2, c: 1250 },
      { t: 3, c: null },
    ],
  };
  // USD 1,250/oz x 3.6725 / 31.1034768 g = AED 147.59/g
  assert.equal(parseChart(body, "platinum"), 14759);
  assert.equal(parseChart({ ...body, currency: "EUR" }, "platinum"), null);
  assert.equal(
    parseChart({ ...body, data_state: { status: "unavailable" } }, "platinum"),
    null,
  );
  assert.equal(parseChart({ points: [{ c: 1 }] }, "palladium"), null);
  assert.equal(parseChart(null, "palladium"), null);
});

test("a metal whose feed failed keeps its last known price", () => {
  const before = {
    filsPerFineGram: { gold: 40000, platinum: 12000, palladium: 11000 },
    asOf: "2026-01-04T10:00:00Z",
    fetchedAt: "2026-01-04T10:00:00Z",
    source: "xaus.com",
    stale: false,
  };
  const fetched = parseSpot({ spot_usd_oz: 2000, silver_usd_oz: 30 }, now);
  const merged = mergeSpot(before, fetched);
  assert.equal(merged.filsPerFineGram.gold, 23615);
  assert.equal(merged.filsPerFineGram.silver, 354);
  assert.equal(merged.filsPerFineGram.platinum, 12000);
  assert.deepEqual(merged.carried, ["platinum", "palladium"]);
  assert.equal(mergeSpot(null, fetched), fetched);
  const full = { ...fetched, filsPerFineGram: { ...before.filsPerFineGram } };
  assert.equal(mergeSpot(before, full).carried, undefined);
});
