import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PIECE_TYPES, blankPiece, normalizePiece } from "../src/pieces.ts";
import { backupJson, readBackup } from "../src/backup.ts";
import {
  iconAfterTypeChange,
  iconName,
  iconsFor,
  isPieceIcon,
  pickIcon,
  shownIcon,
} from "../src/pieceIcons.ts";

const now = new Date("2026-01-05T10:00:00Z");
const types = Object.keys(PIECE_TYPES);
const every = types.flatMap(iconsFor);

test("every kind of piece has shapes to pick from, each with its own name", () => {
  for (const type of types) assert.ok(iconsFor(type).length >= 2, type);
  assert.equal(new Set(every).size, every.length);
  assert.equal(new Set(every.map(iconName)).size, every.length);
});

test("every shape's id is one the database takes", async () => {
  const sql = await readFile(
    new URL(
      "../supabase/migrations/20261224000200_piece_icon.sql",
      import.meta.url,
    ),
    "utf8",
  );
  const form = new RegExp(sql.match(/icon ~ '([^']+)'/)[1]);
  for (const icon of every) {
    assert.match(icon, form);
    assert.ok(icon.length <= 40, icon);
  }
});

test("a piece shows its kind's usual shape until another is picked", () => {
  assert.equal(shownIcon({ type: "bangle", icon: null }), "bangle-plain");
  assert.equal(
    shownIcon({ type: "bangle", icon: "bangle-kada" }),
    "bangle-kada",
  );
  // Picking the usual one stores nothing, so it follows a later change of kind.
  assert.equal(pickIcon("ring-solitaire", "ring"), null);
  assert.equal(pickIcon("earrings-studs", "ring"), "earrings-studs");
});

test("changing the kind drops the old kind's shape and keeps one from elsewhere", () => {
  assert.equal(iconAfterTypeChange("ring-halo", "ring", "bangle"), null);
  assert.equal(
    iconAfterTypeChange("earrings-jhumka", "ring", "bangle"),
    "earrings-jhumka",
  );
  assert.equal(iconAfterTypeChange("earrings-studs", "ring", "earrings"), null);
  assert.equal(iconAfterTypeChange("ring-halo", "ring", "ring"), "ring-halo");
});

test("a stored shape is kept, an unknown one is dropped, and backups carry it", () => {
  const piece = { ...blankPiece(now), name: "Bangle", weightMg: 1000 };
  assert.equal(
    normalizePiece({ ...piece, icon: "bangle-kada" }).icon,
    "bangle-kada",
  );
  for (const icon of ["ring-unheard-of", "toString", 7, undefined]) {
    assert.equal(isPieceIcon(icon), false);
    assert.equal(normalizePiece({ ...piece, icon }).icon, null);
  }
  const back = readBackup(
    backupJson([{ ...piece, icon: "ring-signet" }], [], now),
  );
  assert.equal(back.pieces[0].icon, "ring-signet");
});
