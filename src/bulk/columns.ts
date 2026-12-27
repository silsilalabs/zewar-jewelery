// Works out which column is which, for adding many records at once. Pure, tested in
// test/bulk.test.mjs.
import { currencyIn } from "./values.ts";

/** One thing a column can hold, and the headings it's recognised by, in plain words. */
export type Field<F extends string> = {
  field: F;
  label: string;
  headings: readonly string[];
};

export const MAX_ROWS = 500;

const UNITS = /^(g|gm|gms|gram|grams|kg|oz|tola|tolas)$/;

/** "Total Paid (AED)" is "total paid", and "Weight g" is "weight". */
export function plainHeading(text: string): string {
  const words = text
    .replace(/\([^)]*\)/g, " ")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .split(" ");
  const last = words.at(-1)!;
  if (words.length > 1 && (UNITS.test(last) || currencyIn(last))) words.pop();
  return words.join(" ");
}

/** The unit a heading gives for its column, such as "USD" in "Price (USD)". */
export function headingUnit(text: string): string {
  const inside = /\(([^)]*)\)/.exec(text)?.[1].trim() ?? "";
  const last = text.trim().split(/\s+/).at(-1)!;
  return (
    [inside, last].find(
      (t) =>
        UNITS.test(t.toLowerCase()) ||
        currencyIn(t) ||
        /^(gbx|pence)$/i.test(t),
    ) ?? ""
  );
}

export type Row = {
  /** Its row in what was pasted, counting from 1 as a spreadsheet does. */
  line: number;
  cells: string[];
};

export type Layout<F extends string> = {
  /** The row that names the columns, or null when none does. */
  heading: number | null;
  /** Rows above the headings, such as a title, which aren't read. */
  above: number[];
  /** Each column's heading, or "Column 1" and so on. */
  names: string[];
  /** What each column holds, or null for one that isn't used. */
  fields: (F | null)[];
  rows: Row[];
};

/** What each heading holds. Each thing is taken from one column only, the first that fits. */
export function matchHeadings<F extends string>(
  headings: readonly string[],
  known: readonly Field<F>[],
): (F | null)[] {
  const used = new Set<F>();
  return headings.map((heading) => {
    const plain = plainHeading(heading);
    const found = known.find(
      (k) =>
        !used.has(k.field) &&
        (k.headings.includes(plain) || plainHeading(k.label) === plain),
    );
    if (!plain || !found) return null;
    used.add(found.field);
    return found.field;
  });
}

/** Finds the headings in the first few rows, and the rows under them. */
export function layOut<F extends string>(
  table: readonly string[][],
  known: readonly Field<F>[],
): Layout<F> {
  const all = table
    .map((cells, i) => ({ line: i + 1, cells }))
    .filter(({ cells }) => cells.some(Boolean));
  const at = all.slice(0, 5).findIndex(({ cells }) => {
    const matched = matchHeadings(cells, known).filter(Boolean).length;
    return matched >= Math.min(2, cells.filter(Boolean).length);
  });
  const headings = at < 0 ? [] : all[at].cells;
  const rows = all.slice(at + 1);
  const width = Math.max(
    headings.length,
    // With headings, a cell past the last one is a mistake in its row.
    at < 0 ? Math.max(0, ...rows.map((r) => r.cells.length)) : 0,
  );
  const names = Array.from(
    { length: width },
    (_, i) => headings[i] || `Column ${i + 1}`,
  );
  return {
    heading: at < 0 ? null : all[at].line,
    above: at < 0 ? [] : all.slice(0, at).map((r) => r.line),
    names,
    fields: at < 0 ? names.map(() => null) : matchHeadings(names, known),
    rows,
  };
}

/** Makes one column hold something, and no other column hold it too. */
export function assignColumn<F extends string>(
  fields: readonly (F | null)[],
  column: number,
  field: F | null,
): (F | null)[] {
  return fields.map((f, i) => (i === column ? field : f === field ? null : f));
}

export type Problem<F extends string> = {
  /** The box to fix it in, when there is one. */
  field: F | null;
  text: string;
};

/** A row's cells by what they hold, with the ways any row can be wrong. */
export function readCells<F extends string>(
  row: Row,
  layout: Layout<F>,
): { cells: Partial<Record<F, string>>; problems: Problem<F>[] } {
  const cells: Partial<Record<F, string>> = {};
  layout.fields.forEach((field, i) => {
    const cell = (row.cells[i] ?? "").trim();
    // A dash is how many people leave a cell empty.
    if (field) cells[field] = /^([-–—]|n\/a)$/i.test(cell) ? "" : cell;
  });
  const problems: Problem<F>[] = [];
  if (row.cells.slice(layout.names.length).some(Boolean))
    problems.push({
      field: null,
      text: 'It has more cells than there are headings. In a CSV, put quotes around a number like "1,250".',
    });
  return { cells, problems };
}

const TOTAL: Problem<never> = {
  field: null,
  text: "This looks like a total, not a record. Leave it out.",
};

/** A sheet's total is no record, so nothing else about its row is worth fixing. */
export function markTotals(rows: ReadRow<string>[], table: readonly Row[]) {
  rows.forEach((row, i) => {
    const total = table[i].cells.some((c) =>
      /^(grand |sub ?-?)?totals?:?$/i.test(c),
    );
    if (total) Object.assign(row, { problems: [TOTAL], notes: [], what: [] });
  });
}

/** Names each row by what's in it, so choices about it survive changes to other rows. */
export function rowKeys(rows: readonly Row[]): string[] {
  const seen = new Map<string, number>();
  return rows.map(({ cells }) => {
    const text = cells.join("\t").trimEnd();
    const nth = (seen.get(text) ?? 0) + 1;
    seen.set(text, nth);
    return `${nth}:${text}`;
  });
}

/** What the page shows and saves for one row. */
export type ReadRow<F extends string> = {
  key: string;
  line: number;
  cells: Partial<Record<F, string>>;
  /** Reasons it can't be saved as it is. */
  problems: Problem<F>[];
  /** What was filled in or left aside, to check by eye. */
  notes: string[];
  /** Why it's probably recorded already, or null. */
  twin: string | null;
  /** Whether it was saved in an earlier try. */
  saved: boolean;
  title: string;
  /** Short facts, shown together. */
  what: string[];
  date: string | null;
  amount: string;
};

/** Whether a row will be saved: one that seems to be recorded already waits to be asked for. */
export function isIncluded(
  row: Pick<ReadRow<string>, "key" | "twin" | "saved">,
  choices: ReadonlyMap<string, boolean>,
): boolean {
  return !row.saved && (choices.get(row.key) ?? row.twin === null);
}
