// Reads rows pasted from a spreadsheet, or from a CSV file. Pure, tested in
// test/bulk.test.mjs.

/** The text of a file, however the spreadsheet app encoded it. */
export function decodeText(bytes: Uint8Array): string {
  if (bytes[0] === 0x50 && bytes[1] === 0x4b)
    throw new Error(
      "That's an Excel or Numbers file. Copy the cells and paste them here, or save it as CSV first.",
    );
  const utf16 =
    bytes[0] === 0xff && bytes[1] === 0xfe
      ? "utf-16le"
      : bytes[0] === 0xfe && bytes[1] === 0xff
        ? "utf-16be"
        : null;
  if (utf16) return new TextDecoder(utf16).decode(bytes);
  let text;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    // Excel on Windows saves a plain "CSV" this way.
    text = new TextDecoder("windows-1252").decode(bytes);
  }
  if (text.includes("\0"))
    throw new Error("That file isn't a CSV. Save it as CSV and try again.");
  return text;
}

/** Tabs come from a spreadsheet. Otherwise it's whichever of , and ; splits the first line more. */
function separatorOf(text: string): string {
  const [first] = text.trimStart().split(/\r?\n/, 1);
  if (text.includes("\t")) return "\t";
  const plain = first.replace(/"[^"]*"/g, "");
  return plain.split(";").length > plain.split(",").length ? ";" : ",";
}

/**
 * Splits text into rows of trimmed cells. Blank rows stay, so a row's place here is its
 * place in the spreadsheet.
 */
export function parseTable(source: string): string[][] {
  const text = source.replace(/^\uFEFF/, "");
  if (!text.trim()) return [];
  const separator = separatorOf(text);
  const rows: string[][] = [];
  let row: string[] = [];
  let at = 0;
  while (at <= text.length) {
    let cell = "";
    const quoted = /^ *"/.exec(text.slice(at, at + 20));
    if (quoted) {
      const opened = at;
      at += quoted[0].length;
      for (;;) {
        const close = text.indexOf('"', at);
        if (close < 0) {
          const line = text.slice(0, opened).split("\n").length;
          throw new Error(
            `Line ${line} has a quote mark that's never closed. Close it or take it out.`,
          );
        }
        cell += text.slice(at, close);
        at = close + 1;
        if (text[at] !== '"') break;
        cell += '"';
        at += 1;
      }
    }
    let end = at;
    while (end < text.length && !`${separator}\r\n`.includes(text[end])) end++;
    row.push((cell + text.slice(at, end)).trim());
    at = end + 1;
    if (text[end] === separator) continue;
    if (text[end] === "\r" && text[end + 1] === "\n") at += 1;
    rows.push(row);
    row = [];
  }
  while (rows.length && rows.at(-1)!.every((cell) => !cell)) rows.pop();
  return rows;
}

/** Rows back to text that parseTable reads the same way. */
export function tableText(rows: readonly (readonly string[])[]): string {
  const safe = (cell: string) =>
    /["\t\r\n]/.test(cell) ? `"${cell.replace(/"/g, '""')}"` : cell;
  // A one-column table has no tab to show how it's split, so it's given one.
  return rows
    .map((row) => (row.length > 1 ? row : [...row, ""]).map(safe).join("\t"))
    .join("\n");
}
