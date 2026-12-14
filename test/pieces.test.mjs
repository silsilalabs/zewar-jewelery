import test from "node:test";
import assert from "node:assert/strict";
import {
  blankPiece,
  matchesQuery,
  normalizePiece,
  pieceProblems,
} from "../src/pieces.ts";

const now = new Date("2026-01-05T10:00:00Z");

test("a stored piece is checked, and bad fields fall back to safe defaults", () => {
  const piece = normalizePiece({
    id: "abc",
    karat: 21,
    goldWeightMg: 4500,
    type: "spaceship",
    condition: 7,
    pricePaid: -10,
    purchaseDate: "yesterday",
    tags: ["wedding", 3],
  });
  assert.equal(piece.type, "other");
  assert.equal(piece.condition, "good");
  assert.equal(piece.pricePaid, 0);
  assert.equal(piece.purchaseDate, null);
  assert.deepEqual(piece.tags, ["wedding"]);
});

test("a piece without an id, a known karat or a weight is refused", () => {
  assert.equal(normalizePiece({ karat: 22, goldWeightMg: 1 }), null);
  assert.equal(normalizePiece({ id: "a", karat: 23, goldWeightMg: 1 }), null);
  assert.equal(normalizePiece({ id: "a", karat: 22, goldWeightMg: 0 }), null);
  assert.equal(normalizePiece({ id: "a/b", karat: 22, goldWeightMg: 1 }), null);
  assert.equal(normalizePiece("piece"), null);
});

test("a blank piece needs a name and weight before it can be saved", () => {
  const piece = blankPiece(now);
  assert.deepEqual(Object.keys(pieceProblems(piece)).sort(), [
    "goldWeightMg",
    "name",
  ]);
  const ready = { ...piece, name: "Ring", goldWeightMg: 3000 };
  assert.deepEqual(pieceProblems(ready), {});
  assert.ok(pieceProblems({ ...ready, status: "sold" }).soldPrice);
  assert.ok(pieceProblems({ ...ready, grossWeightMg: 1000 }).grossWeightMg);
  assert.ok(
    pieceProblems({ ...ready, pricePaid: 100, makingCharges: 200 })
      .makingCharges,
  );
});

test("search matches name, shop, type, karat and tags", () => {
  const piece = {
    ...blankPiece(now),
    name: "Mum's bangle",
    purchasedFrom: "Gold Souk",
    tags: ["eid"],
  };
  for (const q of ["bangle", "souk", "ring", "22k", "EID", ""])
    assert.ok(matchesQuery(piece, q), q);
  assert.equal(matchesQuery(piece, "necklace"), false);
});
