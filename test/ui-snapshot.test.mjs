import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import test from "node:test";
import assert from "node:assert/strict";

test("the UI token CSS snapshot has not been hand edited", async () => {
  const snapshot = (
    await readFile(
      new URL("../src/silsila-tokens.css", import.meta.url),
      "utf8",
    )
  ).replace(/\r\n/g, "\n");
  const split = snapshot.indexOf("\n");
  const header = snapshot.slice(0, split);
  const css = snapshot.slice(split + 1);
  const expected = createHash("sha256").update(css).digest("hex");
  assert.match(
    header,
    /^\/\* Generated snapshot of @silsilalabs\/ui v\d+\.\d+\.\d+/,
  );
  assert.match(header, new RegExp(`SHA-256: ${expected} \\*/$`));
});
