import test from "node:test";
import assert from "node:assert/strict";
import { isFresh, parseSpot } from "../src/prices.ts";

const now = new Date("2026-01-05T10:00:00Z");

test("an AED-per-gram price is used as it is", () => {
  const spot = parseSpot(
    {
      xau: { price: 312.456, currency: "AED", unit: "gram" },
      data_state: { status: "fresh", as_of: "2026-01-05T09:58:00Z" },
    },
    now,
  );
  assert.equal(spot.filsPerFineGram, 31246);
  assert.equal(spot.asOf, "2026-01-05T09:58:00Z");
  assert.equal(spot.stale, false);
});

test("without an AED price, the dollar price converts at the peg", () => {
  const spot = parseSpot({ spot_usd_oz: 2000 }, now);
  assert.equal(spot.filsPerFineGram, 23615);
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
