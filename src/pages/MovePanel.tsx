import { useEffect, useState } from "react";
import {
  Alert,
  Button,
  Panel,
  PanelBody,
  PanelHeading,
  Text,
} from "@silsilalabs/ui";
import { moveToAccount } from "../moveToAccount.ts";
import { localStore } from "../store.ts";
import type { PiecesState } from "../usePieces.ts";

/** Offers to move pieces saved on this device into the signed-in account. */
export function MovePanel({ pieces }: { pieces: PiecesState }) {
  const [onDevice, setOnDevice] = useState<number | null>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const [message, setMessage] = useState<{
    tone: "status" | "alert";
    text: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    localStore
      .list()
      .then((list) => active && setOnDevice(list.length))
      .catch(() => active && setOnDevice(0));
    return () => {
      active = false;
    };
  }, [message]);

  if (pieces.where !== "account" || !onDevice) {
    return message ? <Note message={message} /> : null;
  }

  async function move() {
    setMessage(null);
    setProgress(`Moving 0 of ${onDevice}…`);
    const result = await moveToAccount(
      localStore,
      pieces.store,
      (done, total) => setProgress(`Moving ${done} of ${total}…`),
    );
    setProgress(null);
    pieces.reload();
    const count = (n: number) => `${n} ${n === 1 ? "piece" : "pieces"}`;
    setMessage(
      result.failed
        ? {
            tone: "alert",
            text: `Moved ${count(result.moved)}. ${count(result.failed)} couldn't be moved and are still on this device. Try again when you're online.`,
          }
        : {
            tone: "status",
            text: `Moved ${count(result.moved)} to your account.`,
          },
    );
  }

  return (
    <Panel aria-labelledby="move-title">
      <PanelHeading
        title={<span id="move-title">Pieces on this device</span>}
      />
      <PanelBody>
        <Text>
          {onDevice === 1
            ? "1 piece is saved only in this browser."
            : `${onDevice} pieces are saved only in this browser.`}{" "}
          Move them to your account to see them on any device. Photos move with
          them, and each piece leaves this device once it's safely in your
          account.
        </Text>
        <div>
          <Button variant="primary" onClick={move} loading={progress !== null}>
            Move to my account
          </Button>
        </div>
        {progress && (
          <Text tone="muted" role="status">
            {progress}
          </Text>
        )}
        {message && <Note message={message} />}
      </PanelBody>
    </Panel>
  );
}

function Note({
  message,
}: {
  message: { tone: "status" | "alert"; text: string };
}) {
  return (
    <Alert
      tone={message.tone === "alert" ? "danger" : "success"}
      role={message.tone}
    >
      {message.text}
    </Alert>
  );
}
