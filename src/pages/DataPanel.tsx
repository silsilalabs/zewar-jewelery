import { useState } from "react";
import { Download } from "lucide-react";
import {
  Alert,
  Button,
  FileInput,
  Panel,
  PanelBody,
  PanelHeading,
  Text,
} from "@silsilalabs/ui";
import { product } from "../product.ts";
import { backupJson, readBackup } from "../backup.ts";
import type { HoldingsState } from "../useHoldings.ts";
import type { PiecesState } from "../usePieces.ts";

export function DataPanel({
  pieces,
  holdings,
}: {
  pieces: PiecesState;
  holdings: HoldingsState;
}) {
  const [message, setMessage] = useState<{
    tone: "status" | "alert";
    text: string;
  } | null>(null);

  function exportBackup() {
    const copy = backupJson(
      pieces.pieces ?? [],
      holdings.holdings ?? [],
      new Date(),
    );
    const blob = new Blob([copy], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `zewar-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function importBackup(file: File | null) {
    if (!file) return;
    try {
      const copy = readBackup(await file.text());
      const incoming = copy.pieces;
      const known = new Set((pieces.pieces ?? []).map((p) => p.id));
      // The account keys pieces by UUID, so an older id maps to the same UUID every
      // time and a second import of the same copy is still recognised.
      const adopt = pieces.store.adoptId?.bind(pieces.store);
      const adopted = await Promise.all(
        incoming.map(async (p) => ({
          ...p,
          id: adopt ? await adopt(p.id) : p.id,
        })),
      );
      const fresh = adopted.filter((p) => !known.has(p.id));
      // Photos aren't in a copy, so a copied piece starts without them.
      for (const piece of fresh) await pieces.save({ ...piece, photoIds: [] });
      const added = copy.holdings.length
        ? await holdings.addCopies(copy.holdings)
        : 0;
      const kept =
        incoming.length - fresh.length + copy.holdings.length - added;
      setMessage({
        tone: "status",
        text: `Added ${fresh.length} ${fresh.length === 1 ? "piece" : "pieces"}${
          copy.holdings.length
            ? ` and ${added} ${added === 1 ? "investment" : "investments"}`
            : ""
        }${kept > 0 ? `; ${kept} already here were left as they are` : ""}.`,
      });
    } catch (error) {
      setMessage({
        tone: "alert",
        text: error instanceof Error ? error.message : String(error),
      });
    }
  }

  return (
    <Panel aria-labelledby="data-title">
      <PanelHeading title={<span id="data-title">Your records</span>} />
      <PanelBody>
        <Text>
          {pieces.where === "account"
            ? "Your pieces, photos and investments are saved in your account, so they're on any device where you sign in."
            : "Your pieces, photos and investments are saved in this browser on this device."}{" "}
          Download a copy to keep them safe. The copy holds every detail except
          photos.
        </Text>
        <div>
          <Button
            variant="secondary"
            leadingIcon={Download}
            onClick={exportBackup}
            // Waits for both, so a copy never leaves one out without saying so.
            disabled={
              !pieces.pieces ||
              !holdings.holdings ||
              pieces.pieces.length + holdings.holdings.length === 0
            }
          >
            Download a copy
          </Button>
        </div>
        <FileInput
          label="Add from a copy"
          hint={`A copy you downloaded from ${product.name}. Records already here are left as they are.`}
          accept="application/json,.json"
          onChange={(file) => void importBackup(file)}
        />
        {message && (
          <Alert
            tone={message.tone === "alert" ? "danger" : "success"}
            role={message.tone}
          >
            {message.text}
          </Alert>
        )}
      </PanelBody>
    </Panel>
  );
}
