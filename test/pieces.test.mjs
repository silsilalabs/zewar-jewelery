import test from "node:test";
import assert from "node:assert/strict";
import {
  blankPiece,
  defaultFineness,
  matchesQuery,
  normalizePiece,
  pieceProblems,
} from "../src/pieces.ts";

const now = new Date("2026-01-05T10:00:00Z");

test("a stored piece is checked, and bad fields fall back to safe defaults", () => {
  const piece = normalizePiece({
    id: "abc",
    karat: 21,
    weightMg: 4500,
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
  assert.equal(normalizePiece({ karat: 22, weightMg: 1 }), null);
  assert.equal(normalizePiece({ id: "a", karat: 23, weightMg: 1 }), null);
  assert.equal(normalizePiece({ id: "a", karat: 22, weightMg: 0 }), null);
  assert.equal(normalizePiece({ id: "a/b", karat: 22, weightMg: 1 }), null);
  assert.equal(normalizePiece("piece"), null);
});

test("a blank piece needs a name and weight before it can be saved", () => {
  const piece = blankPiece(now);
  assert.deepEqual(Object.keys(pieceProblems(piece)).sort(), [
    "name",
    "weightMg",
  ]);
  const ready = { ...piece, name: "Ring", weightMg: 3000 };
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

test("a gold-only record from the first version reads as gold at its fineness", () => {
  const piece = normalizePiece({ id: "old", karat: 18, goldWeightMg: 2500 });
  assert.equal(piece.metal, "gold");
  assert.equal(piece.fineness, 750);
  assert.equal(piece.weightMg, 2500);
  assert.equal(piece.mint, "");
  assert.equal(piece.heldAsSavings, false);
  assert.equal(piece.serial, "");
});

test("each metal only takes its own purities", () => {
  assert.equal(
    normalizePiece({ id: "a", metal: "silver", fineness: 925, weightMg: 1 })
      .metal,
    "silver",
  );
  assert.equal(
    normalizePiece({ id: "a", metal: "silver", fineness: 916, weightMg: 1 }),
    null,
  );
  assert.equal(
    normalizePiece({ id: "a", metal: "copper", fineness: 999, weightMg: 1 }),
    null,
  );
  const ready = { ...blankPiece(now), name: "Ring", weightMg: 3000 };
  assert.ok(pieceProblems({ ...ready, metal: "silver" }).fineness);
  assert.deepEqual(
    pieceProblems({ ...ready, metal: "silver", fineness: 925 }),
    {},
  );
});

test("purity defaults suit the kind of piece", () => {
  assert.equal(defaultFineness("gold", "ring"), 916);
  assert.equal(defaultFineness("gold", "coin"), 999);
  assert.equal(defaultFineness("silver", "bangle"), 925);
  assert.equal(defaultFineness("platinum", "bar"), 999);
});

test("a coin or bar keeps its mint and serial, and search finds them", () => {
  const bar = normalizePiece({
    id: "bar1",
    type: "bar",
    metal: "gold",
    fineness: 999,
    weightMg: 100000,
    mint: "Example Refinery",
    serial: "AB 12345",
  });
  assert.equal(bar.type, "bar");
  assert.equal(bar.mint, "Example Refinery");
  for (const q of ["refinery", "ab 123", "gold", "999", "24k"])
    assert.ok(matchesQuery(bar, q), q);
  const tooLong = normalizePiece({
    id: "c",
    type: "coin",
    metal: "silver",
    fineness: 999,
    weightMg: 31103,
    serial: "x".repeat(200),
  });
  assert.equal(tooLong.serial.length, 60);
});
