import test from "node:test";
import assert from "node:assert/strict";
import { blankPiece } from "../src/pieces.ts";
import {
  isUuid,
  legacyUuid,
  photoPath,
  pieceToRow,
  rowToPiece,
  thumbPath,
} from "../src/cloudRows.ts";
import { moveToAccount } from "../src/moveToAccount.ts";

const now = new Date("2026-01-05T10:00:00Z");
const ID = "6f1d2c3b-4a59-4e8f-9a7b-1c2d3e4f5a6b";

function piece(over = {}) {
  return { ...blankPiece(now), id: ID, name: "Ring", weightMg: 5000, ...over };
}

test("a piece survives the trip to a row and back", () => {
  const original = piece({
    pricePaid: 120000,
    tags: ["gift"],
    notes: "From mum",
  });
  const back = rowToPiece(pieceToRow(original), []);
  for (const key of [
    "id",
    "name",
    "metal",
    "fineness",
    "weightMg",
    "pricePaid",
    "notes",
  ]) {
    assert.deepEqual(back[key], original[key], key);
  }
  assert.deepEqual(back.tags, ["gift"]);
});

test("a piece kept out of Sifr stays out after the trip to a row and back", () => {
  const row = pieceToRow(piece({ includeInSifr: false }));
  assert.equal(row.include_in_sifr, false);
  assert.equal(rowToPiece(row, []).includeInSifr, false);
  // Rows saved before the switch existed count in Sifr.
  const { include_in_sifr, ...older } = pieceToRow(piece());
  assert.equal(include_in_sifr, true);
  assert.equal(rowToPiece(older, []).includeInSifr, true);
});

test("a picked icon survives the trip, and rows from before icons have none", () => {
  const row = pieceToRow(piece({ icon: "ring-halo" }));
  assert.equal(rowToPiece(row, []).icon, "ring-halo");
  const { icon, ...older } = row;
  assert.equal(icon, "ring-halo");
  assert.equal(rowToPiece(older, []).icon, null);
});

test("values the database would refuse are dropped or trimmed before writing", () => {
  const row = pieceToRow(
    piece({
      name: "   ",
      grossWeightMg: 4000,
      pricePaid: 1000,
      makingCharges: 5000,
      type: "coin",
      heldAsSavings: true,
      tags: Array.from({ length: 30 }, (_, i) => "t" + i),
    }),
  );
  assert.equal(row.name, "Untitled piece");
  assert.equal(row.gross_weight_mg, null);
  assert.equal(row.making_charges, null);
  assert.equal(row.held_as_savings, false);
  assert.equal(row.tags.length, 20);
  assert.equal(row.sold_date, null);
});

test("photos come back in their saved order", () => {
  const photos = [
    { id: "b", piece_id: ID, storage_path: "x/b.jpg", position: 1 },
    {
      id: "other",
      piece_id: "elsewhere",
      storage_path: "x/o.jpg",
      position: 0,
    },
    { id: "a", piece_id: ID, storage_path: "x/a.jpg", position: 0 },
  ];
  assert.deepEqual(rowToPiece(pieceToRow(piece()), photos).photoIds, [
    "a",
    "b",
  ]);
});

test("ids and photo paths have the shape the database expects", () => {
  assert.ok(isUuid(ID));
  assert.ok(!isUuid("lx9k2-local"));
  assert.equal(photoPath("u1", "p1", "f1"), "u1/p1/f1.jpg");
});

test("an older id always maps to the same UUID for the same person", async () => {
  const a = await legacyUuid("user-1", "lx9k2-local");
  assert.ok(isUuid(a));
  assert.equal(await legacyUuid("user-1", "lx9k2-local"), a);
  assert.notEqual(await legacyUuid("user-2", "lx9k2-local"), a);
  assert.notEqual(await legacyUuid("user-1", "other"), a);
});

function memoryStore(initial = [], { failOn, account = false } = {}) {
  const pieces = new Map(initial.map((p) => [p.id, p]));
  const photos = new Map();
  let n = 0;
  return {
    pieces,
    photos,
    async list() {
      return [...pieces.values()];
    },
    async get(id) {
      return pieces.get(id) ?? null;
    },
    async save(p) {
      if (failOn?.(p)) throw new Error("offline");
      pieces.set(p.id, p);
    },
    async remove(id) {
      pieces.delete(id);
    },
    async putPhoto(blob) {
      n += 1;
      const id = "photo-" + n;
      photos.set(id, blob);
      return id;
    },
    async getPhoto(id) {
      return photos.get(id) ?? null;
    },
    async removePhoto(id) {
      photos.delete(id);
    },
    ...(account
      ? { adoptId: async (id) => (isUuid(id) ? id : legacyUuid("user-1", id)) }
      : {}),
  };
}

test("moving copies pieces and photos, then clears them from the device", async () => {
  const device = memoryStore([
    piece({ photoIds: ["d1"] }),
    piece({ id: "local-1", name: "Chain" }),
  ]);
  device.photos.set("d1", "photo bytes");
  const account = memoryStore([], { account: true });
  const seen = [];
  const result = await moveToAccount(device, account, (done, total) =>
    seen.push(done + "/" + total),
  );
  assert.deepEqual(result, { moved: 2, failed: 0 });
  assert.deepEqual(seen, ["1/2", "2/2"]);
  assert.equal(device.pieces.size, 0);
  const moved = await account.list();
  assert.equal(moved.length, 2);
  assert.ok(moved.every((p) => isUuid(p.id)));
  const ring = moved.find((p) => p.name === "Ring");
  assert.equal(ring.id, ID);
  assert.equal(await account.getPhoto(ring.photoIds[0]), "photo bytes");
  const chain = moved.find((p) => p.name === "Chain");
  assert.equal(chain.id, await legacyUuid("user-1", "local-1"));
});

test("a piece that fails to move stays on the device", async () => {
  const device = memoryStore([piece(), piece({ id: "local-2", name: "Coin" })]);
  const account = memoryStore([], { failOn: (p) => p.name === "Coin" });
  const result = await moveToAccount(device, account);
  assert.deepEqual(result, { moved: 1, failed: 1 });
  assert.deepEqual([...device.pieces.keys()], ["local-2"]);
});

test("a photo's small copy sits beside it, in the same person's folder", () => {
  assert.equal(thumbPath(photoPath("me", "p1", "f1")), "me/p1/f1-thumb.jpg");
});
