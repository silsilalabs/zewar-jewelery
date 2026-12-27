import test from "node:test";
import assert from "node:assert/strict";
import {
  hrefFor,
  oppositeTheme,
  routeFrom,
  themeFrom,
} from "../src/settings.ts";

test("the stored theme overrides the system, but invalid values don't", () => {
  assert.equal(themeFrom("light", true), "light");
  assert.equal(themeFrom("dark", false), "dark");
  assert.equal(themeFrom("unsupported", true), "dark");
  assert.equal(themeFrom(null, false), "light");
  assert.equal(oppositeTheme("dark"), "light");
  assert.equal(oppositeTheme("light"), "dark");
});

test("every route round-trips through its address", () => {
  for (const route of [
    { name: "landing" },
    { name: "portfolio" },
    { name: "pieces" },
    { name: "new" },
    { name: "manyPieces" },
    { name: "piece", id: "abc-123" },
    { name: "edit", id: "abc-123" },
    { name: "investments" },
    { name: "newInvestment" },
    { name: "manyInvestments" },
    { name: "investment", id: "abc-123" },
    { name: "editInvestment", id: "abc-123" },
    { name: "rates" },
    { name: "zakat" },
    { name: "account" },
    { name: "settings" },
  ]) {
    assert.deepEqual(routeFrom(hrefFor(route)), route);
  }
});

test("unknown, empty and malformed addresses open the landing", () => {
  for (const value of [
    "",
    "#/",
    "#/missing",
    "#/pieces/a b",
    "#/pieces/x/delete",
    "#/investments/x/delete",
  ]) {
    assert.deepEqual(routeFrom(value), { name: "landing" });
  }
});
