// The demo's store: the sample collection held in memory. Changes last until the page
// is closed or reloaded, and nothing is sent anywhere.
import bangles from "./assets/demo/bangles.svg";
import coin from "./assets/demo/coin.svg";
import goldBar from "./assets/demo/gold-bar.svg";
import necklace from "./assets/demo/necklace.svg";
import ring from "./assets/demo/ring.svg";
import silverBar from "./assets/demo/silver-bar.svg";
import { demoPieces } from "./demo.ts";
import type { DemoPhotoId } from "./demo.ts";
import type { Piece } from "./metals.ts";
import type { PieceStore } from "./store.ts";

const ILLUSTRATIONS: Record<DemoPhotoId, string> = {
  "demo-bangles": bangles,
  "demo-necklace": necklace,
  "demo-ring": ring,
  "demo-gold-bar": goldBar,
  "demo-coin": coin,
  "demo-silver-bar": silverBar,
};

export function createDemoStore(now = new Date()): PieceStore {
  const pieces = new Map<string, Piece>(
    demoPieces(now).map((piece) => [piece.id, piece]),
  );
  const photos = new Map<string, Blob>();
  return {
    async list() {
      return [...pieces.values()].map((piece) => structuredClone(piece));
    },
    async get(id) {
      const piece = pieces.get(id);
      return piece ? structuredClone(piece) : null;
    },
    async save(piece) {
      pieces.set(piece.id, structuredClone(piece));
    },
    async remove(id) {
      const piece = pieces.get(id);
      pieces.delete(id);
      for (const photo of piece?.photoIds ?? []) photos.delete(photo);
    },
    async putPhoto(blob) {
      const id = crypto.randomUUID();
      photos.set(id, blob);
      return id;
    },
    async getPhoto(id) {
      const own = photos.get(id);
      if (own) return own;
      const url = ILLUSTRATIONS[id as DemoPhotoId];
      if (!url) return null;
      try {
        const response = await fetch(url);
        return response.ok ? await response.blob() : null;
      } catch {
        return null;
      }
    },
    async removePhoto(id) {
      photos.delete(id);
    },
  };
}
