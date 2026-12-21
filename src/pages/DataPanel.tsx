import { useRef, useState } from "react";
import { Download, Upload } from "lucide-react";
import {
  Alert,
  Button,
  Inline,
  Panel,
  PanelBody,
  PanelHeading,
  Text,
  VisuallyHidden,
} from "@silsilalabs/ui";
import { backupJson, readBackup } from "../backup.ts";
import type { PiecesState } from "../usePieces.ts";

export function DataPanel({ pieces }: { pieces: PiecesState }) {
  const [message, setMessage] = useState<{
    tone: "status" | "alert";
    text: string;
  } | null>(null);
  const picker = useRef<HTMLInputElement>(null);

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
    <Panel aria-labelledby="data-title">
      <PanelHeading title={<span id="data-title">Your records</span>} />
      <PanelBody>
        <Text>
          {pieces.where === "account"
            ? "Your pieces and photos are saved in your account, so they're on any device where you sign in."
            : "Your pieces and photos are saved in this browser on this device."}{" "}
          Download a copy to keep them safe. The copy holds every detail except
          photos.
        </Text>
        <Inline gap="3" wrap>
          <Button
            variant="secondary"
            leadingIcon={Download}
            onClick={exportBackup}
            disabled={!pieces.pieces?.length}
          >
            Download a copy
          </Button>
          <Button
            variant="secondary"
            leadingIcon={Upload}
            onClick={() => picker.current?.click()}
          >
            Add from a copy
          </Button>
          <VisuallyHidden>
            <input
              ref={picker}
              type="file"
              accept="application/json,.json"
              aria-label="Add from a copy"
              tabIndex={-1}
              onChange={(e) => {
                void importBackup(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </VisuallyHidden>
        </Inline>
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
