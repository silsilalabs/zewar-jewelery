// A JSON copy of the pieces, without photos, and investments, so a person can keep or move
// their records.
import type { Holding } from "./holdings.ts";
import { normalizeHolding } from "./holdings.ts";
import type { Piece } from "./metals.ts";
import { normalizePiece } from "./pieces.ts";

export const BACKUP_KIND = "zewar-backup";

export function backupJson(
  pieces: readonly Piece[],
  holdings: readonly Holding[],
  now: Date,
): string {
  return JSON.stringify(
    {
      kind: BACKUP_KIND,
      version: 1,
      exported: now.toISOString(),
      pieces: pieces.map((piece) => ({ ...piece, photoIds: [] })),
      investments: holdings,
    },
    null,
    2,
  );
}

/** Reads a backup. Throws with a plain message when the file isn't one. */
export function readBackup(text: string): {
  pieces: Piece[];
  holdings: Holding[];
} {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("That file isn't a Zewar backup.");
  }
  const root = data as {
    kind?: unknown;
    pieces?: unknown;
    investments?: unknown;
  };
  if (root?.kind !== BACKUP_KIND || !Array.isArray(root.pieces)) {
    throw new Error("That file isn't a Zewar backup.");
  }
  // Copies made before Zewar kept investments don't have any.
  const investments = Array.isArray(root.investments) ? root.investments : [];
  return {
    pieces: root.pieces
      .map(normalizePiece)
      .filter((p): p is Piece => p !== null),
    holdings: investments
      .map(normalizeHolding)
      .filter((h): h is Holding => h !== null),
  };
}
