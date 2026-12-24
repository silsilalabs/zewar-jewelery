import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  readExchanges,
  searchStocks,
  uaeStocks,
} from "../src/stocks/search.ts";
import { MARKETS, marketCurrency } from "../src/holdings.ts";

const read = (name) =>
  readExchanges(
    JSON.parse(
      readFileSync(new URL(`../src/stocks/${name}.json`, import.meta.url)),
    ),
  );
const all = [...uaeStocks(), ...read("us"), ...read("world")];
const find = (text) =>
  searchStocks(all, text).map(({ ticker, place }) => `${ticker} ${place}`);

test("a stock is found by its name, its ticker or another name for it", () => {
  assert.equal(find("apple")[0], "AAPL US");
  assert.equal(find("aapl")[0], "AAPL US");
  assert.equal(find("coca cola")[0], "KO US");
  assert.equal(find("Coca-Cola")[0], "KO US");
  assert.equal(find("AT&T")[0], "T US");
  assert.equal(find("brk.b")[0], "BRK.B US");
  assert.equal(find("emaar")[0], "EMAAR Dubai");
  assert.equal(find("etisalat")[0], "ETISALAT Abu Dhabi");
  assert.equal(find("nestle switzerland").length, 0);
  assert.ok(find("google").includes("GOOGL US"));
  assert.ok(find("jpmorgan chase").includes("JPM US"));
  assert.ok(find("aramco").includes("2222 Saudi Arabia"));
});

test("the funds people hold most come first", () => {
  assert.deepEqual(find("s&p 500 etf").slice(0, 3), [
    "VOO US",
    "SPY US",
    "IVV US",
  ]);
  assert.ok(find("halal").includes("SPUS US"));
});

test("nothing typed, or nothing like it, finds nothing", () => {
  assert.deepEqual(find(""), []);
  assert.deepEqual(find(" & "), []);
  assert.deepEqual(find("zzyzx private holding"), []);
});

test("everything in the list can be saved as an investment", () => {
  const seen = new Set();
  for (const s of all) {
    const id = `${s.place} ${s.ticker} ${s.kind}`;
    assert.ok(!seen.has(id), `${id} is there twice`);
    seen.add(id);
    assert.ok(s.name && s.name.length <= 120, id);
    assert.ok(s.ticker && s.ticker.length <= 20, id);
    assert.ok(Object.hasOwn(MARKETS, s.market), id);
    assert.match(s.currency, /^[A-Z]{3}$/, id);
    const currency = marketCurrency(s.market);
    assert.ok(currency === null || currency === s.currency, id);
  }
});
