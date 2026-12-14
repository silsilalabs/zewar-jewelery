// Moves pieces kept on this device into the signed-in account, photos included.
// Each piece is removed from the device only after it's safely in the account.
import type { Piece } from "./metals.ts";
import type { PieceStore } from "./store.ts";

export type MoveResult = { moved: number; failed: number };

export async function moveToAccount(
  device: PieceStore,
  account: PieceStore,
  onProgress?: (done: number, total: number) => void,
): Promise<MoveResult> {
  const pieces = await device.list();
  let moved = 0;
  let failed = 0;
  for (const [i, piece] of pieces.entries()) {
    try {
      const photoIds: string[] = [];
      for (const id of piece.photoIds) {
        const blob = await device.getPhoto(id);
        if (blob) photoIds.push(await account.putPhoto(blob));
      }
      // Older on-device ids become ids the account can hold, the same one each time.
      const id = account.adoptId ? await account.adoptId(piece.id) : piece.id;
      const copy: Piece = { ...piece, id, photoIds };
      await account.save(copy);
      await device.remove(piece.id);
      moved += 1;
    } catch {
      failed += 1;
    }
    onProgress?.(i + 1, pieces.length);
  }
  return { moved, failed };
}
