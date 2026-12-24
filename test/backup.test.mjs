import test from "node:test";
import assert from "node:assert/strict";
import { backupJson, readBackup } from "../src/backup.ts";
import { demoHoldings } from "../src/demo.ts";
import { blankPiece } from "../src/pieces.ts";

test("a backup round-trips its pieces without photos", () => {
  const piece = {
    ...blankPiece(new Date("2026-01-01")),
    name: "Coin",
    weightMg: 8000,
    photoIds: ["x"],
  };
  const back = readBackup(
    backupJson([piece], [], new Date("2026-01-02")),
  ).pieces;
  assert.equal(back.length, 1);
  assert.equal(back[0].name, "Coin");
  assert.deepEqual(back[0].photoIds, []);
});

test("a backup keeps investments with everything bought, sold and paid out", () => {
  const holdings = demoHoldings(new Date("2026-01-01"));
  const back = readBackup(backupJson([], holdings, new Date("2026-01-02")));
  assert.deepEqual(back.holdings, holdings);
});

test("a copy from before investments still opens", () => {
  const old = JSON.stringify({ kind: "zewar-backup", version: 1, pieces: [] });
  assert.deepEqual(readBackup(old), { pieces: [], holdings: [] });
});

test("other files are refused with a plain message", () => {
  assert.throws(() => readBackup("not json"), /isn't a Zewar backup/);
  assert.throws(() => readBackup('{"pieces": []}'), /isn't a Zewar backup/);
});
