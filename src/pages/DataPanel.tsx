import { useState } from "react";
import { backupJson, readBackup } from "../backup.ts";
import { isUuid } from "../cloudRows.ts";
import type { PiecesState } from "../usePieces.ts";

export function DataPanel({ pieces }: { pieces: PiecesState }) {
  const [message, setMessage] = useState<{
    tone: "status" | "alert";
    text: string;
  } | null>(null);

  function exportBackup() {
    const blob = new Blob([backupJson(pieces.pieces ?? [], new Date())], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `zewar-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function importBackup(file: File | undefined) {
    if (!file) return;
    try {
      const incoming = readBackup(await file.text());
      const known = new Set((pieces.pieces ?? []).map((p) => p.id));
      const fresh = incoming.filter((p) => !known.has(p.id));
      for (const piece of fresh) {
        // The account keys pieces by UUID; older copies may use other ids.
        const id =
          pieces.where === "account" && !isUuid(piece.id)
            ? crypto.randomUUID()
            : piece.id;
        // Photos aren't in a copy, so a copied piece starts without them.
        await pieces.save({ ...piece, id, photoIds: [] });
      }
      setMessage({
        tone: "status",
        text: `Added ${fresh.length} ${fresh.length === 1 ? "piece" : "pieces"}${
          incoming.length > fresh.length
            ? `; ${incoming.length - fresh.length} already here were left as they are`
            : ""
        }.`,
      });
    } catch (error) {
      setMessage({
        tone: "alert",
        text: error instanceof Error ? error.message : String(error),
      });
    }
  }

  return (
    <section className="panel" aria-labelledby="data-title">
      <div className="panel-body">
        <h2 id="data-title">Your records</h2>
        <p>
          {pieces.where === "account"
            ? "Your pieces and photos are saved in your account, so they're on any device where you sign in."
            : "Your pieces and photos are saved in this browser on this device."}{" "}
          Download a copy to keep them safe. The copy holds every detail except
          photos.
        </p>
        <div className="actions">
          <button
            type="button"
            onClick={exportBackup}
            disabled={!pieces.pieces?.length}
          >
            Download a copy
          </button>
          <label className="secondary file-button">
            Add from a copy
            <input
              type="file"
              accept="application/json,.json"
              className="sr-only"
              onChange={(e) => {
                void importBackup(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </label>
        </div>
        {message && <p role={message.tone}>{message.text}</p>}
      </div>
    </section>
  );
}
