import test from "node:test";
import assert from "node:assert/strict";
import { isIncluded, layOut } from "../src/bulk/columns.ts";
import {
  HOLDING_FIELDS,
  byTicker,
  groupEntries,
  readHoldings,
} from "../src/bulk/holdings.ts";
import { PIECE_FIELDS, readPieces } from "../src/bulk/pieces.ts";
import { decodeText, parseTable, tableText } from "../src/bulk/table.ts";
import {
  dateOrderOf,
  readDate,
  readMoney,
  readQuantity,
  readWeight,
} from "../src/bulk/values.ts";
import { positionOf } from "../src/holdings.ts";

const options = (more = {}) => ({
  existing: [],
  order: "day",
  today: "2026-12-27",
  choices: new Map(),
  listed: byTicker([
    stock("AAPL", "Apple Inc.", "us", "USD", "US"),
    stock("FAB", "US Fund", "us", "USD", "US"),
    stock("FAB", "First Abu Dhabi Bank", "uae", "AED", "Abu Dhabi"),
    stock("AIR", "AAR Corp.", "us", "USD", "US"),
    stock("AIR", "Airbus SE", "other", "EUR", "Paris"),
    stock("AAPL", "Apple CDR", "other", "CAD", "Toronto"),
    stock("SAP", "SAP SE", "other", "EUR", "Germany"),
  ]),
  idFor: (key) => `id-${key.replace(/[^A-Za-z0-9]/g, "")}`.slice(0, 64),
  ...more,
});
const stock = (ticker, name, market, currency, place) => ({
  ticker,
  name,
  kind: "stock",
  market,
  currency,
  place,
});
const pieces = (text, more) =>
  readPieces(layOut(parseTable(text), PIECE_FIELDS), options(more));
const records = (text, more) =>
  readHoldings(layOut(parseTable(text), HOLDING_FIELDS), options(more));
const problems = (row) => row.problems.map((p) => p.field);

test("tables read from tabs, commas and semicolons, with quotes and line breaks", () => {
  assert.deepEqual(parseTable("a\tb\r\n1,5\t2\r\n"), [
    ["a", "b"],
    ["1,5", "2"],
  ]);
  assert.deepEqual(parseTable('\uFEFFa,b\n"1,250","say ""hi""\nthere"\n'), [
    ["a", "b"],
    ["1,250", 'say "hi"\nthere'],
  ]);
  assert.deepEqual(parseTable("a;b\n1,5;2"), [
    ["a", "b"],
    ["1,5", "2"],
  ]);
  assert.deepEqual(parseTable("a,b\n\n1,\n , \n"), [
    ["a", "b"],
    [""],
    ["1", ""],
  ]);
  assert.deepEqual(parseTable(" \n"), []);
  assert.throws(() => parseTable('a,b\n1,"open\n2,3'), /Line 2 .*never closed/);
});

test("a table written back reads the same", () => {
  for (const rows of [
    [
      ["a", 'x "y"'],
      ["", "tab\there"],
      ["1,250", "two\nlines"],
    ],
    [["one, column"], ["2"]],
  ]) {
    const back = parseTable(tableText(rows)).map((r) =>
      r.slice(0, rows[0].length),
    );
    assert.deepEqual(back, rows);
  }
});

test("files decode however the spreadsheet saved them", () => {
  const utf16 = new Uint8Array([0xff, 0xfe, ...Buffer.from("é", "utf16le")]);
  assert.equal(decodeText(utf16), "é");
  assert.equal(decodeText(new TextEncoder().encode("é")), "é");
  assert.equal(decodeText(new Uint8Array([0xe9])), "é");
  assert.throws(() => decodeText(new Uint8Array([0x50, 0x4b, 3, 4])), /Excel/);
});

test("numbers that could mean two things are refused", () => {
  assert.equal(readQuantity("AED 1,250.50").digits, "1250.50");
  assert.equal(readQuantity("1,25,000").digits, "125000");
  assert.equal(readQuantity("١٢٫٥").digits, "12.5");
  for (const text of ["12,5", "1.250,50", "1.250.000", "1/2", "", "abc", "1 2"])
    assert.equal(readQuantity(text), null, text);
  assert.equal(readMoney("Dhs. 1,250.5", 2).value, 125050);
  assert.equal(readMoney("US$ 5", 2).currency, "USD");
  assert.equal(readMoney("(5.00)", 2).negative, true);
  assert.match(readMoney("120p", 2), /pence/);
  assert.match(readMoney("1.255", 2), /decimal/);
  assert.match(readMoney("5 per gram", 2), /currency/);
});

test("weights read in grams, kilos, troy ounces and tola", () => {
  assert.equal(readWeight("12.5 g"), 12500);
  assert.equal(readWeight("1 oz"), 31103);
  assert.equal(readWeight("10 Tola"), 116638);
  assert.equal(readWeight("1", "kg"), 1_000_000);
  assert.equal(readWeight("5 g", "oz"), 5000);
  for (const text of ["-5", "5 lb", "1.2345"])
    assert.equal(readWeight(text), null, text);
});

test("dates read in the usual ways, and only real days", () => {
  for (const text of [
    "2025-04-03",
    "3/4/2025",
    "03.04.25",
    "3 Apr 2025",
    "3-April-25",
    "Apr 3, 2025",
    "3rd April 2025",
    "2025-04-03 10:15",
  ])
    assert.equal(readDate(text, "day"), "2025-04-03", text);
  assert.equal(readDate("4/3/2025", "month"), "2025-04-03");
  assert.equal(readDate("5/5/98", "day"), "1998-05-05");
  for (const text of [
    "31/2/2025",
    "25/12",
    "Apr 2025",
    "45000",
    "",
    "3 Foo 2025",
  ])
    assert.equal(readDate(text, "day"), null, text);
});

test("a day above 12 settles the date order for every row", () => {
  const order = (...texts) => dateOrderOf(texts);
  assert.deepEqual(order("3/4/2025"), { order: "day", unsure: true });
  assert.deepEqual(order("3/4/2025", "4/25/2025"), {
    order: "month",
    unsure: false,
  });
  assert.deepEqual(order("3/4/2025", "25/4/2025"), {
    order: "day",
    unsure: false,
  });
  assert.deepEqual(order("5/5/2025", "2025-01-02"), {
    order: "day",
    unsure: false,
  });
  assert.equal(order("13/4/2025", "4/13/2025", "1/2/2025").unsure, true);
});

test("headings are found by many names, under a title, and unknown ones stay unused", () => {
  const layout = layOut(
    parseTable("My gold\n\nItem\tWt (g)\tCost AED\tWorth now\nRing\t5\t900\t1"),
    PIECE_FIELDS,
  );
  assert.deepEqual(layout.fields, ["name", "weight", "pricePaid", null]);
  assert.deepEqual(layout.above, [1]);
  assert.equal(layout.heading, 3);
  assert.equal(layout.rows[0].line, 4);
  const bare = layOut(parseTable("Ring\t5\nChain\t6"), PIECE_FIELDS);
  assert.equal(bare.heading, null);
  assert.equal(bare.rows.length, 2);
  assert.deepEqual(bare.fields, [null, null]);
});

test("every field's own label is recognised, so the blank sheet works", () => {
  for (const known of [PIECE_FIELDS, HOLDING_FIELDS])
    assert.deepEqual(
      layOut([known.map((f) => f.label), ["x"]], known).fields,
      known.map((f) => f.field),
    );
});

test("a full row becomes the piece the form would save", () => {
  const [row] = pieces(
    "Name\tType\tMetal\tPurity\tWeight (g)\tGross weight\tDate\tShop\tPaid\tMaking\tStones\tTags\tCondition\n" +
      "Test bangle\tBangles\tGold\t22K\t12.5\t14\t03/04/2025\tTest shop\tAED 4,000\t350\t100\twedding, mum\tExcellent",
  );
  assert.deepEqual(row.problems, []);
  assert.deepEqual(row.notes, []);
  const { piece } = row;
  assert.equal(piece.type, "bangle");
  assert.equal(piece.fineness, 916);
  assert.equal(piece.weightMg, 12500);
  assert.equal(piece.grossWeightMg, 14000);
  assert.equal(piece.purchaseDate, "2025-04-03");
  assert.equal(piece.pricePaid, 400000);
  assert.equal(piece.makingCharges, 35000);
  assert.equal(piece.stonesValue, 10000);
  assert.deepEqual(piece.tags, ["wedding", "mum"]);
  assert.equal(piece.condition, "excellent");
});

test("purity reads as karat, fineness or percent", () => {
  const fineness = (metal, purity) => {
    const [row] = pieces(
      `Name\tMetal\tPurity\tWeight\tPaid\nTest ring\t${metal}\t${purity}\t1\t1`,
    );
    return row.problems.length ? null : row.piece.fineness;
  };
  for (const [metal, purity, expected] of [
    ["Gold", "22 kt", 916],
    ["Gold", "22", 916],
    ["Gold", "917", 916],
    ["Gold", "91.6%", 916],
    ["Gold", "0.75", 750],
    ["Gold", "999.9", 999],
    ["22K gold", "", 916],
    ["Sterling silver", "", 925],
    ["Silver", "0.925", 925],
    ["Platinum", "950", 950],
    ["Gold", "20K", null],
    ["Silver", "22K", null],
    ["Gold plated", "18K", null],
    ["Copper", "", null],
  ])
    assert.equal(fineness(metal, purity), expected, `${metal} ${purity}`);
});

test("anything filled in for a piece is said", () => {
  const [row] = pieces("Name\tWeight\n18K gold earrings\t3");
  assert.deepEqual(row.problems, []);
  assert.equal(row.piece.type, "earrings");
  assert.equal(row.piece.fineness, 750);
  assert.equal(row.notes.length, 3); // type, metal, gift
  const [usual] = pieces("Name\tMetal\tWeight\tPaid\nTest ring\tgold\t3\t1");
  assert.ok(usual.notes.some((n) => /usual 22K/.test(n)));
  const [bar] = pieces(
    "Name\tMetal\tPurity\tWeight\tPaid\tStones\nTest bar\tgold\t24K\t1 oz\t1\t50",
  );
  assert.equal(bar.piece.weightMg, 31103);
  assert.ok(bar.notes.some((n) => /Stones value isn't kept/.test(n)));
});

test("a piece's mistakes are all named, and nothing is guessed past them", () => {
  const head =
    "Name\tType\tMetal\tPurity\tWeight\tPaid\tDate\tQty\tStatus\tSold for";
  const wrong = (line) => problems(pieces(`${head}\n${line}`)[0]);
  assert.deepEqual(wrong("A\tring\tgold\t22K\t12,5\t1"), ["weight"]);
  assert.deepEqual(wrong("\tring\tgold\t22K\t1\t1"), ["name"]);
  assert.deepEqual(wrong("A\twidget\tgold\t22K\t1\t1"), ["type"]);
  assert.deepEqual(wrong("A\tring\tgold\t22K\t1\tUSD 5"), ["pricePaid"]);
  assert.deepEqual(wrong("A\tring\tgold\t22K\t1\t1\t1/1/2027"), [
    "purchaseDate",
  ]);
  assert.deepEqual(wrong("A\tring\tgold\t22K\t1\t1\t\t2"), ["quantity"]);
  assert.deepEqual(wrong("A\tring\tgold\t22K\t1\t1\t\t\tSold"), ["soldPrice"]);
  assert.deepEqual(wrong("A\tring\tgold\t22K\t1\t1\t\t\tOwned\t5"), ["status"]);
  assert.deepEqual(wrong("Total\tring\tgold\t22K\t99\t1"), [null]);
  // An unquoted 1,250 in a CSV shifts the cells after it.
  const [shifted] = pieces("Name,Metal,Weight,Paid\nRing,gold,5,1,250");
  assert.ok(problems(shifted).includes(null));
});

test("a piece already recorded is left out until asked for", () => {
  const text =
    "Name\tMetal\tPurity\tWeight\tPaid\nTest ring\tgold\t22K\t5\t900";
  const [first] = pieces(text);
  const existing = [{ ...first.piece, id: "another" }];
  const [again] = pieces(text, { existing });
  assert.ok(again.twin);
  assert.equal(isIncluded(again, new Map()), false);
  assert.equal(isIncluded(again, new Map([[again.key, true]])), true);
  // One saved by an earlier, interrupted try is known by its id and never saved twice.
  const [saved] = pieces(text, { existing: [first.piece] });
  assert.equal(saved.saved, true);
  assert.equal(isIncluded(saved, new Map([[saved.key, true]])), false);
  // Two bangles alike are both kept, with a note.
  const twice = pieces(`${text}\nTest ring\tgold\t22K\t5\t900`);
  assert.notEqual(twice[0].piece.id, twice[1].piece.id);
  assert.ok(twice[1].notes.some((n) => /same as row 2/.test(n)));
});

const TRADES = "Symbol\tAction\tDate\tShares\tPrice\tAmount\tCommission";

test("trades group under one investment, in any order", () => {
  const rows = records(
    `${TRADES}\nAAPL\tSell\t5/3/2025\t-5\t$130\t\t5\nAAPL\tBuy\t1/2/2025\t10\t100\t\t5\nAAPL\tDividend\t6/3/2025\t\t\t20`,
  );
  assert.deepEqual(
    rows.flatMap((r) => r.problems),
    [],
  );
  const [group, ...rest] = groupEntries(rows, new Map());
  assert.equal(rest.length, 0);
  assert.equal(group.isNew, true);
  assert.equal(group.holding.name, "Apple Inc.");
  assert.equal(group.holding.currency, "USD");
  assert.equal(group.entries.length, 3);
  const p = positionOf(group.entries);
  assert.equal(p.units, 5e8);
  assert.equal(p.income, Math.round(20 * 367.25));
});

test("a sale of more than was held is a problem, unless it's left out", () => {
  const text = `${TRADES}\nAAPL\tBuy\t1/2/2025\t10\t100\nAAPL\tSell\t2/2/2025\t11\t100`;
  const rows = records(text);
  assert.deepEqual(rows.map(problems), [[], ["units"]]);
  const out = records(text, { choices: new Map([[rows[1].key, false]]) });
  assert.deepEqual(out.map(problems), [[], []]);
});

test("records join an investment already there, and repeats are left out", () => {
  const first = records(`${TRADES}\nAAPL\tBuy\t1/2/2025\t10\t100`);
  const [{ holding, entries }] = groupEntries(first, new Map());
  const existing = [
    { ...holding, entries: entries.map((e) => ({ ...e, id: "old" })) },
  ];
  const rows = records(
    `${TRADES}\nAAPL\tBuy\t1/2/2025\t10\t100\nAAPL\tSell\t3/2/2025\t4\t110`,
    { existing },
  );
  assert.ok(rows[0].twin);
  const [group] = groupEntries(rows, new Map());
  assert.equal(group.isNew, false);
  assert.equal(group.holding.id, holding.id);
  assert.deepEqual(
    group.entries.map((e) => e.type),
    ["sell"],
  );
  // The same stock at two brokers has to say which.
  const two = [
    { ...existing[0], broker: "One" },
    { ...existing[0], id: "b", broker: "Two" },
  ];
  const line = `${TRADES}\tBroker\nAAPL\tBuy\t9/2/2025\t1\t100\t\t`;
  assert.deepEqual(problems(records(line, { existing: two })[0]), ["broker"]);
  assert.equal(records(`${line}\tTwo`, { existing: two })[0].holding.id, "b");
});

test("a ticker's market and currency are never guessed between two", () => {
  const head = "Ticker\tType\tDate\tUnits\tPrice\tCurrency\tRate";
  const one = (line) => records(`${head}\n${line}`)[0];
  assert.deepEqual(problems(one("FAB\tbuy\t1/2/2025\t1\t10")), ["market"]);
  assert.equal(one("FAB\tbuy\t1/2/2025\t1\t10\tAED").holding.market, "uae");
  assert.equal(one("ADX:FAB\tbuy\t1/2/2025\t1\t10").holding.market, "uae");
  assert.equal(one("FAB\tbuy\t1/2/2025\t1\tAED 10").holding.market, "uae");
  assert.deepEqual(problems(one("ZZZZ\tbuy\t1/2/2025\t1\t10")), ["currency"]);
  assert.deepEqual(problems(one("SAP\tbuy\t1/2/2025\t1\t10")), ["rate"]);
  assert.equal(one("SAP\tbuy\t1/2/2025\t1\t10\tEUR\t4.02").entry.rate, 4020000);
  assert.deepEqual(problems(one("AAPL\tbuy\t1/2/2025\t1\t€10")), ["rate"]);
  assert.deepEqual(problems(one("VOD\tbuy\t1/2/2025\t1\t72\tGBp\t4.6")), [
    "currency",
  ]);
});

test("two companies sharing a ticker are told apart by name, or asked about", () => {
  const one = (line) =>
    records(`Ticker\tName\tDate\tUnits\tPrice\tRate\n${line}`)[0];
  const airbus = one("AIR\tAirbus SE\t1/2/2025\t10\t100\t4.02");
  assert.deepEqual(airbus.problems, []);
  assert.equal(airbus.holding.currency, "EUR");
  assert.equal(one("AIR\tAAR Corp\t1/2/2025\t10\t100").holding.currency, "USD");
  const unnamed = one("AIR\t\t1/2/2025\t10\t100");
  assert.deepEqual(problems(unnamed), ["market"]);
  assert.match(unnamed.problems[0].text, /AAR Corp.*Airbus/);
  // The same company elsewhere doesn't stop its US listing.
  assert.equal(one("AAPL\t\t1/2/2025\t10\t100").holding.currency, "USD");
});

test("a price can come from the total, but not when a fee may be inside it", () => {
  const [row] = records(`${TRADES}\nAAPL\tBuy\t1/2/2025\t4\t\t100`);
  assert.equal(row.entry.price, 25_000_000);
  assert.ok(row.notes.some((n) => /worked out/.test(n)));
  assert.deepEqual(
    problems(records(`${TRADES}\nAAPL\tBuy\t1/2/2025\t4\t\t100\t1`)[0]),
    ["price"],
  );
  assert.deepEqual(
    problems(records(`${TRADES}\nAAPL\tBuy\t1/2/2025\t4\t25\t500`)[0]),
    ["amount"],
  );
  assert.deepEqual(
    problems(records(`${TRADES}\nAAPL\tSplit\t1/2/2025\t4\t25`)[0]),
    ["type"],
  );
});
