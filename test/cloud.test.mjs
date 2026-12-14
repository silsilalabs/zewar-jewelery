import test from "node:test";
import assert from "node:assert/strict";
import { blankPiece } from "../src/pieces.ts";
import { isUuid, photoPath, pieceToRow, rowToPiece } from "../src/cloudRows.ts";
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

function memoryStore(initial = [], { failOn } = {}) {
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
  };
}

test("moving copies pieces and photos, then clears them from the device", async () => {
  const device = memoryStore([
    piece({ photoIds: ["d1"] }),
    piece({ id: "local-1", name: "Chain" }),
  ]);
  device.photos.set("d1", "photo bytes");
  const account = memoryStore();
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
});

test("a piece that fails to move stays on the device", async () => {
  const device = memoryStore([piece(), piece({ id: "local-2", name: "Coin" })]);
  const account = memoryStore([], { failOn: (p) => p.name === "Coin" });
  const result = await moveToAccount(device, account);
  assert.deepEqual(result, { moved: 1, failed: 1 });
  assert.deepEqual([...device.pieces.keys()], ["local-2"]);
});
