import test from "node:test";
import assert from "node:assert/strict";
import { oppositeTheme, routeFrom, themeFrom } from "../src/settings.ts";

test("the stored theme overrides the system, but invalid values don't", () => {
  assert.equal(themeFrom("light", true), "light");
  assert.equal(themeFrom("dark", false), "dark");
  assert.equal(themeFrom("unsupported", true), "dark");
  assert.equal(themeFrom(null, false), "light");
  assert.equal(oppositeTheme("dark"), "light");
  assert.equal(oppositeTheme("light"), "dark");
});

test("the workspace is explicit; unknown and empty hashes open the landing", () => {
  assert.equal(routeFrom("#/app"), "workspace");
  assert.equal(routeFrom("#/account"), "account");
  for (const value of ["", "#/", "#/missing"]) {
    assert.equal(routeFrom(value), "landing");
  }
});
