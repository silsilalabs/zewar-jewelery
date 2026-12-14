// Moves pieces kept on this device into the signed-in account, photos included.
// Each piece is removed from the device only after it's safely in the account.
import type { Piece } from "./metals.ts";
import type { PieceStore } from "./store.ts";
import { isUuid } from "./cloudRows.ts";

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
      // Records imported from older copies may have ids the database can't hold.
      const copy: Piece = {
        ...piece,
        id: isUuid(piece.id) ? piece.id : crypto.randomUUID(),
        photoIds,
      };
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
