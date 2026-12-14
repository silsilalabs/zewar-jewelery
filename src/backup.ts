// A JSON copy of the pieces, without photos, so a person can keep or move their records.
import type { Piece } from "./metals.ts";
import { normalizePiece } from "./pieces.ts";

export const BACKUP_KIND = "zewar-backup";

export function backupJson(pieces: readonly Piece[], now: Date): string {
  return JSON.stringify(
    {
      kind: BACKUP_KIND,
      version: 1,
      exported: now.toISOString(),
      pieces: pieces.map((piece) => ({ ...piece, photoIds: [] })),
    },
    null,
    2,
  );
}

/** Reads a backup. Throws with a plain message when the file isn't one. */
export function readBackup(text: string): Piece[] {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("That file isn't a Zewar backup.");
  }
  const root = data as { kind?: unknown; pieces?: unknown };
  if (root?.kind !== BACKUP_KIND || !Array.isArray(root.pieces)) {
    throw new Error("That file isn't a Zewar backup.");
  }
  return root.pieces.map(normalizePiece).filter((p): p is Piece => p !== null);
}
