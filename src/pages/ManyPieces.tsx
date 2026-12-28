import { useCallback } from "react";
import type { Layout } from "../bulk/columns.ts";
import { PIECE_FIELDS, readPieces } from "../bulk/pieces.ts";
import type { PieceField, PieceRow } from "../bulk/pieces.ts";
import { hrefFor } from "../settings.ts";
import type { PiecesState } from "../usePieces.ts";
import { BulkAdd } from "./BulkAdd.tsx";
import type { ReadOptions } from "./BulkAdd.tsx";

const DATES: PieceField[] = ["purchaseDate", "soldDate"];

export function ManyPieces({ pieces }: { pieces: PiecesState }) {
  const existing = pieces.pieces;
  const read = useCallback(
    (layout: Layout<PieceField>, options: ReadOptions) =>
      readPieces(layout, { ...options, existing: existing ?? [] }),
    [existing],
  );
  return (
    <BulkAdd<PieceField, PieceRow>
      title="Add many pieces"
      description="Paste rows from a spreadsheet, check them, and add them all together. Photos can be added to each piece later."
      back={{ href: hrefFor({ name: "pieces" }), label: "Pieces" }}
      noun={["piece", "pieces"]}
      fields={PIECE_FIELDS}
      dateFields={DATES}
      amountLabel="Paid"
      template="pieces.csv"
      waiting={existing ? null : "Loading your pieces…"}
      error={pieces.error}
      read={read}
      save={(rows, onSaved) =>
        pieces.saveMany(
          rows.map((r) => r.piece),
          onSaved,
        )
      }
    />
  );
}
