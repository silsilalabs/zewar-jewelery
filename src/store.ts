// The on-device store: pieces and their photos in IndexedDB. It works with no account
// or server; a synced store can replace it behind the same interface.
import type { Piece } from "./metals.ts";
import { normalizePiece } from "./pieces.ts";

export interface PieceStore {
  list(): Promise<Piece[]>;
  get(id: string): Promise<Piece | null>;
  save(piece: Piece): Promise<void>;
  remove(id: string): Promise<void>;
  putPhoto(blob: Blob): Promise<string>;
  getPhoto(id: string): Promise<Blob | null>;
  /** A small copy for lists, where the store keeps one. */
  getThumb?(id: string): Promise<Blob | null>;
  removePhoto(id: string): Promise<void>;
  /**
   * The id a piece from elsewhere (an older copy or this device) takes in this store.
   * The same piece always gets the same id, so bringing it in twice is noticed.
   */
  adoptId?(id: string): Promise<string>;
}

const DB_NAME = "zewar";
const DB_VERSION = 1;

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

let opened: Promise<IDBDatabase> | undefined;

function db(): Promise<IDBDatabase> {
  opened ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const database = req.result;
      if (!database.objectStoreNames.contains("pieces")) {
        database.createObjectStore("pieces", { keyPath: "id" });
      }
      if (!database.objectStoreNames.contains("photos")) {
        database.createObjectStore("photos");
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () =>
      reject(
        req.error ?? new Error("This browser can't open on-device storage."),
      );
  });
  return opened;
}

async function store(name: "pieces" | "photos", mode: IDBTransactionMode) {
  return (await db()).transaction(name, mode).objectStore(name);
}

export const localStore: PieceStore = {
  async list() {
    const rows = await request((await store("pieces", "readonly")).getAll());
    return rows.map(normalizePiece).filter((p): p is Piece => p !== null);
  },
  async get(id) {
    return normalizePiece(
      await request((await store("pieces", "readonly")).get(id)),
    );
  },
  async save(piece) {
    await request((await store("pieces", "readwrite")).put(piece));
  },
  async remove(id) {
    const piece = await this.get(id);
    await request((await store("pieces", "readwrite")).delete(id));
    for (const photo of piece?.photoIds ?? []) await this.removePhoto(photo);
  },
  async putPhoto(blob) {
    const id = crypto.randomUUID();
    await request((await store("photos", "readwrite")).put(blob, id));
    return id;
  },
  async getPhoto(id) {
    const value = await request((await store("photos", "readonly")).get(id));
    return value instanceof Blob ? value : null;
  },
  async removePhoto(id) {
    await request((await store("photos", "readwrite")).delete(id));
  },
};

/** The long side of the small copy shown in lists, sharp on a phone at its 56px size. */
export const THUMB_SIDE = 256;

/** Shrinks a photo to at most 1600px on its long side as a JPEG, so the device store stays small. */
export async function shrinkPhoto(file: Blob, maxSide = 1600): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) =>
        blob
          ? resolve(blob)
          : reject(new Error("That photo couldn't be read.")),
      "image/jpeg",
      0.82,
    ),
  );
}
