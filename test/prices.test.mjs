import test from "node:test";
import assert from "node:assert/strict";
import {
  fetchSpot,
  fetchStored,
  isFresh,
  lastKnownSpot,
  mergeSpot,
  parseChart,
  parseSpot,
  parseStored,
} from "../src/prices.ts";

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

const xausSpot = {
  xau: { price: 400, currency: "AED", unit: "gram" },
  silver_usd_oz: 30,
};
const xausChart = { currency: "USD", points: [{ c: 1000 }] };
const goldApiPrices = { XAU: 3500, XAG: 40, XPT: 1300, XPD: 900 };

/** Stands in for fetch: `xaus` answers its addresses, `goldApi` lists the symbols it prices. */
function sources(t, { xaus, goldApi = [] }) {
  const asked = [];
  t.mock.method(globalThis, "fetch", async (address) => {
    const url = new URL(address);
    asked.push(url.host);
    if (url.host === "xaus.com") return xaus(url);
    const symbol = url.pathname.split("/").pop();
    if (!goldApi.includes(symbol)) return new Response(null, { status: 503 });
    return Response.json({
      symbol,
      currency: "USD",
      price: goldApiPrices[symbol],
      updatedAt: "2026-01-05T09:59:00Z",
    });
  });
  return asked;
}
const everySymbol = Object.keys(goldApiPrices);
const down = () => Response.json({ error: "usage_exceeded" }, { status: 503 });

test("xaus.com is enough when it has every price", async (t) => {
  const asked = sources(t, {
    xaus: (url) =>
      Response.json(url.pathname.endsWith("/spot") ? xausSpot : xausChart),
    goldApi: everySymbol,
  });
  const spot = await fetchSpot();
  assert.equal(spot.source, "xaus.com");
  assert.deepEqual(spot.dailyClose, ["platinum", "palladium"]);
  assert.ok(!asked.includes("api.gold-api.com"));
});

test("gold-api.com takes over when xaus.com is down or unreachable", async (t) => {
  for (const xaus of [
    down,
    () => {
      throw new TypeError("Failed to fetch");
    },
  ]) {
    sources(t, { xaus, goldApi: everySymbol });
    const spot = await fetchSpot();
    assert.equal(spot.source, "gold-api.com");
    assert.equal(spot.asOf, "2026-01-05T09:59:00Z");
    // USD 3,500/oz x 3.6725 / 31.1034768 g = AED 413.26/g
    assert.equal(spot.filsPerFineGram.gold, 41326);
    assert.deepEqual(Object.keys(spot.filsPerFineGram).sort(), [
      "gold",
      "palladium",
      "platinum",
      "silver",
    ]);
    t.mock.restoreAll();
  }
});

test("gold-api.com fills in only the metals xaus.com is missing", async (t) => {
  sources(t, {
    xaus: (url) =>
      url.pathname.endsWith("/spot") ? Response.json(xausSpot) : down(),
    goldApi: everySymbol,
  });
  const spot = await fetchSpot();
  assert.equal(spot.filsPerFineGram.gold, 40000);
  // USD 1,300/oz x 3.6725 / 31.1034768 g = AED 153.50/g
  assert.equal(spot.filsPerFineGram.platinum, 15350);
  assert.equal(spot.source, "xaus.com and gold-api.com");
});

test("a price xaus.com marks old is replaced, or kept when there's nothing newer", async (t) => {
  const xaus = (url) =>
    Response.json(
      url.pathname.endsWith("/spot") ? { ...xausSpot, stale: true } : xausChart,
    );
  sources(t, { xaus, goldApi: everySymbol });
  assert.equal((await fetchSpot()).source, "gold-api.com");
  t.mock.restoreAll();
  sources(t, { xaus });
  const old = await fetchSpot();
  assert.equal(old.filsPerFineGram.gold, 40000);
  assert.equal(old.stale, true);
});

test("metals only xaus.com has are kept when its old gold price is replaced", async (t) => {
  sources(t, {
    xaus: (url) =>
      Response.json(
        url.pathname.endsWith("/spot")
          ? { ...xausSpot, stale: true }
          : xausChart,
      ),
    goldApi: ["XAU"],
  });
  const spot = await fetchSpot();
  assert.deepEqual(spot.filsPerFineGram, {
    gold: 41326,
    silver: 354,
    platinum: 11807,
    palladium: 11807,
  });
  assert.equal(spot.stale, false);
  assert.equal(spot.source, "gold-api.com and xaus.com");
  assert.deepEqual(spot.dailyClose, ["platinum", "palladium"]);
  assert.deepEqual(spot.carried, ["silver"]);
});

test("with every source down there is no live price", async (t) => {
  sources(t, { xaus: down });
  await assert.rejects(fetchSpot(), /No live gold price/);
});

const row = (metal, fils, source = "gold-api.com") => ({
  metal,
  fils_per_gram: fils,
  as_of: "2026-01-05T09:30:00+00:00",
  fetched_at: "2026-01-05T09:30:05+00:00",
  source,
});

test("stored prices are read as last known, and never count as fresh", () => {
  const spot = parseStored([
    row("gold", 41000),
    row("silver", 400),
    row("palladium", 1),
    row("copper", 400),
    null,
  ]);
  assert.deepEqual(spot.filsPerFineGram, { gold: 41000, silver: 400 });
  assert.equal(spot.lastKnown, true);
  assert.equal(isFresh(spot, new Date("2026-01-05T09:31:00Z")), false);
  assert.equal(parseStored([row("silver", 400)]), null);
  assert.equal(parseStored({ message: "no such table" }), null);
});

test("the newer of the device's and the stored prices is shown", () => {
  const stored = parseStored([row("gold", 41000), row("silver", 400)]);
  const saved = {
    filsPerFineGram: { gold: 39000, platinum: 15000 },
    asOf: "2026-01-04T09:00:00Z",
    fetchedAt: "2026-01-04T09:00:00Z",
    source: "xaus.com",
    stale: false,
  };
  const known = lastKnownSpot(saved, stored);
  assert.deepEqual(known.filsPerFineGram, {
    gold: 41000,
    silver: 400,
    platinum: 15000,
  });
  const newer = { ...saved, asOf: "2026-01-05T09:45:00Z" };
  assert.equal(lastKnownSpot(newer, stored).filsPerFineGram.gold, 39000);
  assert.equal(lastKnownSpot(newer, null).lastKnown, true);
  assert.equal(lastKnownSpot(null, stored).filsPerFineGram.gold, 41000);
  assert.equal(lastKnownSpot(null, null), null);
});

test("stored prices are skipped without a backend or when it fails", async (t) => {
  assert.equal(await fetchStored(null), null);
  t.mock.method(globalThis, "fetch", async () => down());
  assert.equal(
    await fetchStored({ url: "https://example.com", key: "k" }),
    null,
  );
});
