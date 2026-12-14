import test from "node:test";
import assert from "node:assert/strict";
import { DEMO_PHOTO_IDS, demoPieces } from "../src/demo.ts";
import { normalizePiece, pieceProblems } from "../src/pieces.ts";

const now = new Date("2026-12-14T08:00:00Z");

test("every demo piece is valid and survives the stored-piece check unchanged", () => {
  const pieces = demoPieces(now);
  assert.ok(pieces.length >= 10);
  for (const piece of pieces) {
    assert.deepEqual(pieceProblems(piece), {}, piece.name);
    assert.deepEqual(normalizePiece(piece), piece, piece.name);
    assert.ok(piece.purchaseDate && piece.purchaseDate <= "2026-12-14");
  }
});

test("the demo covers gold karats, other metals, coins, bars and a sale", () => {
  const pieces = demoPieces(now);
  const gold = new Set(
    pieces.filter((p) => p.metal === "gold").map((p) => p.fineness),
  );
  for (const fineness of [999, 916, 875, 750]) assert.ok(gold.has(fineness));
  for (const metal of ["silver", "platinum"])
    assert.ok(pieces.some((p) => p.metal === metal));
  for (const type of ["coin", "bar"])
    assert.ok(pieces.some((p) => p.type === type));
  assert.ok(pieces.some((p) => p.status === "sold"));
  assert.ok(pieces.some((p) => p.heldAsSavings));
});

test("demo photos point only at the demo's own illustrations", () => {
  const used = demoPieces(now).flatMap((p) => p.photoIds);
  assert.ok(used.length > 0);
  for (const id of used) assert.ok(DEMO_PHOTO_IDS.includes(id), id);
});

test("each call gives a fresh copy", () => {
  const first = demoPieces(now);
  first[0].name = "changed";
  assert.notEqual(demoPieces(now)[0].name, "changed");
});
