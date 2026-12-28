import test from "node:test";
import assert from "node:assert/strict";
import { blankHolding } from "../src/holdings.ts";
import { blankPiece } from "../src/pieces.ts";
import {
  forgetCopies,
  sameRecords,
  savedHoldings,
  savedPieces,
} from "../src/savedCopy.ts";

function memory(limit = Infinity) {
  const kept = new Map();
  return {
    get length() {
      return kept.size;
    },
    key: (i) => [...kept.keys()][i] ?? null,
    getItem: (key) => kept.get(key) ?? null,
    setItem(key, value) {
      if (value.length > limit) throw new Error("QuotaExceededError");
      kept.set(key, value);
    },
    removeItem: (key) => kept.delete(key),
  };
}

const now = new Date("2026-01-05T10:00:00Z");
const piece = { ...blankPiece(now), id: "p1", name: "Ring", weightMg: 5000 };
const holding = { ...blankHolding(now), id: "h1", name: "Test Company" };

test("records come back the same for the person they belong to", () => {
  const storage = memory();
  savedPieces("me", storage).write([piece]);
  savedHoldings("me", storage).write([holding]);
  assert.deepEqual(savedPieces("me", storage).read(), [piece]);
  assert.deepEqual(savedHoldings("me", storage).read(), [holding]);
});

test("nobody is shown someone else's copy", () => {
  const storage = memory();
  savedPieces("me", storage).write([piece]);
  assert.equal(savedPieces("you", storage).read(), null);
});

test("an empty collection is remembered as empty, and no copy as none", () => {
  const storage = memory();
  assert.equal(savedPieces("me", storage).read(), null);
  savedPieces("me", storage).write([]);
  assert.deepEqual(savedPieces("me", storage).read(), []);
});

test("a copy that can't be read in full isn't shown in part", () => {
  const storage = memory();
  savedPieces("me", storage).write([piece, { ...piece, metal: "tin" }]);
  assert.equal(savedPieces("me", storage).read(), null);
  storage.setItem("zewar-copy-pieces", "{half");
  assert.equal(savedPieces("me", storage).read(), null);
});

test("a copy too big to keep leaves no older one behind", () => {
  const storage = memory(2000);
  const copy = savedPieces("me", storage);
  copy.write([piece]);
  copy.write(Array.from({ length: 50 }, () => piece));
  assert.equal(copy.read(), null);
});

test("forgetting removes the copies and nothing else", () => {
  const storage = memory();
  storage.setItem("zewar-theme", "dark");
  savedPieces("me", storage).write([piece]);
  savedHoldings("me", storage).write([holding]);
  forgetCopies(storage);
  assert.equal(storage.length, 1);
  assert.equal(storage.getItem("zewar-theme"), "dark");
});

test("the same records are recognised, and a change is noticed", () => {
  assert.equal(sameRecords([piece], [{ ...piece }]), true);
  assert.equal(sameRecords([piece], [{ ...piece, weightMg: 5001 }]), false);
  assert.equal(sameRecords([piece], []), false);
});

test("a browser that blocks storage keeps nothing and still works", (t) => {
  const before = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    get() {
      throw new Error("SecurityError");
    },
  });
  t.after(() => {
    if (before) Object.defineProperty(globalThis, "localStorage", before);
    else delete globalThis.localStorage;
  });
  for (const copy of [savedPieces("me"), savedHoldings("me")]) {
    copy.write([]);
    assert.equal(copy.read(), null);
  }
  forgetCopies();
});
