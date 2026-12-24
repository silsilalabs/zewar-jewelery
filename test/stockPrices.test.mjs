import test from "node:test";
import assert from "node:assert/strict";
import { demoHoldings } from "../src/demo.ts";
import {
  canPrice,
  fetchQuote,
  isTicker,
  keyWorks,
  parseQuote,
} from "../src/stockPrices.ts";

const now = new Date("2026-12-24T18:00:00Z");
const QUOTE = {
  symbol: "BLBD",
  currency: "USD",
  close: "125.12345",
  timestamp: 1798084800,
  last_quote_at: 1798127940,
};

test("a quote gives a price in millionths and when it was set", () => {
  assert.deepEqual(parseQuote(QUOTE, "blbd", now), {
    price: 125123450,
    at: new Date(1798127940 * 1000).toISOString(),
  });
  // A time still to come is no use, so the time it was fetched stands in.
  const future = parseQuote(
    { ...QUOTE, last_quote_at: 1999999999 },
    "BLBD",
    now,
  );
  assert.equal(future.at, now.toISOString());
});

test("another ticker, another currency or no price is never taken", () => {
  for (const wrong of [
    { symbol: "OTHER" },
    { currency: "CAD" },
    { close: "0" },
    { close: null },
    { close: "NaN" },
  ])
    assert.deepEqual(parseQuote({ ...QUOTE, ...wrong }, "BLBD", now), {
      problem: "missing",
    });
  assert.deepEqual(parseQuote(null, "BLBD", now), { problem: "missing" });
  assert.deepEqual(parseQuote({ code: 404 }, "BLBD", now), {
    problem: "missing",
  });
});

test("a refused key and a used-up plan are told apart", () => {
  assert.deepEqual(parseQuote({ code: 401 }, "X", now), { problem: "key" });
  assert.deepEqual(parseQuote({ code: 429 }, "X", now), { problem: "limit" });
});

test("only US tickers still held are asked about", () => {
  const [us, uae] = demoHoldings(now);
  assert.ok(canPrice(us));
  assert.ok(!canPrice(uae));
  assert.ok(!canPrice({ ...us, ticker: "" }));
  assert.ok(!canPrice({ ...us, entries: [] }));
});

test("the key goes in a header, not the address, and failures are quiet", async (t) => {
  const calls = [];
  let answer = () => Response.json(QUOTE);
  t.mock.method(globalThis, "fetch", async (url, init) => {
    calls.push([String(url), init.headers.Authorization]);
    return answer();
  });
  assert.equal((await fetchQuote("BLBD", "secret-key")).price, 125123450);
  assert.ok(!calls[0][0].includes("secret-key"));
  assert.equal(calls[0][1], "apikey secret-key");

  answer = () => new Response("oops", { status: 429 });
  assert.deepEqual(await fetchQuote("BLBD", "k"), { problem: "limit" });
  assert.equal(await keyWorks("k"), true);
  answer = () => Response.json({ code: 401 }, { status: 401 });
  assert.equal(await keyWorks("k"), false);
  answer = () => {
    throw new TypeError("offline");
  };
  assert.deepEqual(await fetchQuote("BLBD", "k"), { problem: "down" });
  await assert.rejects(keyWorks("k"));
});

test("only something shaped like a ticker is asked about", () => {
  for (const good of ["AAPL", "brk.b", "BF-B"]) assert.ok(isTicker(good));
  for (const bad of ["", "A&B=1", "two words", "A".repeat(21), null, 5])
    assert.ok(!isTicker(bad));
});
