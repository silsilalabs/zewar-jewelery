import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

const [source] = process.argv.slice(2);
if (!source) {
  console.error(
    "Usage: npm run sync:ui -- /path/to/checked-out/silsilalabs/ui",
  );
  process.exit(1);
}
const manifest = JSON.parse(
  await readFile(join(source, "package.json"), "utf8"),
);
if (
  manifest.name !== "@silsilalabs/ui" ||
  !/^\d+\.\d+\.\d+(?:-[a-z0-9.-]+)?$/i.test(manifest.version)
) {
  throw new Error("Expected a versioned @silsilalabs/ui checkout.");
}
const css = (await readFile(join(source, "tokens.css"), "utf8")).replace(
  /\r\n/g,
  "\n",
);
if (
  !css.startsWith("/* Generated from tokens.json.") ||
  !css.includes("--sl-canvas:")
) {
  throw new Error("Expected the generated UI token CSS.");
}
const hash = createHash("sha256").update(css).digest("hex");
await writeFile(
  new URL("../src/silsila-tokens.css", import.meta.url),
  `/* Generated snapshot of @silsilalabs/ui v${manifest.version}. SHA-256: ${hash} */\n${css}`,
);
