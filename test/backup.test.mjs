import test from "node:test";
import assert from "node:assert/strict";
import { backupJson, readBackup } from "../src/backup.ts";
import { blankPiece } from "../src/pieces.ts";

test("a backup round-trips its pieces without photos", () => {
  const piece = {
    ...blankPiece(new Date("2026-01-01")),
    name: "Coin",
    goldWeightMg: 8000,
    photoIds: ["x"],
  };
  const back = readBackup(backupJson([piece], new Date("2026-01-02")));
  assert.equal(back.length, 1);
  assert.equal(back[0].name, "Coin");
  assert.deepEqual(back[0].photoIds, []);
});

test("other files are refused with a plain message", () => {
  assert.throws(() => readBackup("not json"), /isn't a Zewar backup/);
  assert.throws(() => readBackup('{"pieces": []}'), /isn't a Zewar backup/);
});
