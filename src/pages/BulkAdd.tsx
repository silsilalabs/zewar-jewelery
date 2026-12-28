// Adding many records at once: paste rows or pick a CSV file, check every row, then save.
import { useDeferredValue, useMemo, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { Download } from "lucide-react";
import {
  Alert,
  Badge,
  Button,
  ButtonLink,
  Dialog,
  FileInput,
  Form,
  Grid,
  Inline,
  Panel,
  PanelBody,
  PanelHeading,
  ProgressBar,
  SegmentedControl,
  Select,
  Spinner,
  Table,
  Text,
  TextArea,
  TextField,
} from "@silsilalabs/ui";
import { MAX_ROWS, assignColumn, isIncluded, layOut } from "../bulk/columns.ts";
import type { Field, Layout, ReadRow } from "../bulk/columns.ts";
import { decodeText, parseTable, tableText } from "../bulk/table.ts";
import { dateOrderOf } from "../bulk/values.ts";
import type { DateOrder } from "../bulk/values.ts";
import { PageHeader } from "../ui.tsx";
import { today } from "./holdingFields.tsx";

export type ReadOptions = {
  order: DateOrder;
  today: string;
  choices: ReadonlyMap<string, boolean>;
  idFor: (key: string) => string;
};

/** Columns chosen by hand, kept for as long as the headings stay the same. */
type Chosen<F extends string> = { headings: string; fields: (F | null)[] };

const headingsOf = (layout: Pick<Layout<string>, "heading" | "names">) =>
  `${layout.heading === null}:${layout.names.join("\t")}`;

const NOT_USED = "none";

const showDate = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString("en-AE", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

/** "1 piece", "30 pieces". */
const counted = (n: number, [one, many]: readonly [string, string]) =>
  `${n} ${n === 1 ? one : many}`;

type Show = "all" | "fix" | "check";

function badgeFor<F extends string>(row: ReadRow<F>, included: boolean) {
  if (row.saved) return { tone: "success", label: "Added" } as const;
  if (!included) return { tone: "neutral", label: "Left out" } as const;
  if (row.problems.length) return { tone: "danger", label: "Fix" } as const;
  if (row.notes.length) return { tone: "warning", label: "Check" } as const;
  return { tone: "success", label: "Ready" } as const;
}

export function BulkAdd<F extends string, R extends ReadRow<F>>({
  title,
  description,
  back,
  noun,
  fields,
  dateFields,
  amountLabel,
  template,
  waiting,
  error,
  read,
  save,
}: {
  title: string;
  description: string;
  back: { href: string; label: string };
  noun: readonly [string, string];
  fields: readonly Field<F>[];
  dateFields: readonly F[];
  /** What the money shown for each row is called. */
  amountLabel: string;
  /** The blank sheet's file name. */
  template: string;
  /** What has to load before rows can be checked, or null. */
  waiting: string | null;
  error: ReactNode;
  read: (layout: Layout<F>, options: ReadOptions) => R[];
  save: (rows: R[], onSaved: (count: number) => void) => Promise<void>;
}) {
  const [text, setText] = useState("");
  const [fileProblem, setFileProblem] = useState<string | null>(null);
  const [chosen, setChosen] = useState<Chosen<F> | null>(null);
  const [showColumns, setShowColumns] = useState(false);
  const [pickedOrder, setPickedOrder] = useState<DateOrder | null>(null);
  const [choices, setChoices] = useState<ReadonlyMap<string, boolean>>(
    new Map(),
  );
  const [show, setShow] = useState<Show>("all");
  const [editing, setEditing] = useState<R | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  const [done, setDone] = useState<{ count: number; left: string[] } | null>(
    null,
  );
  const ids = useRef(new Map<string, string>());
  const doneRef = useRef<HTMLDivElement>(null);

  const settled = useDeferredValue(text);
  const { table, layout, problem } = useMemo(() => {
    try {
      const table = parseTable(settled);
      const found = layOut(table, fields);
      const layout =
        chosen?.headings === headingsOf(found)
          ? { ...found, fields: chosen.fields }
          : found;
      const problem =
        layout.rows.length > MAX_ROWS
          ? `That's ${layout.rows.length} rows. Add up to ${MAX_ROWS} at a time.`
          : table.length && !layout.rows.length
            ? "Those are only headings. Copy the rows under them too."
            : null;
      return { table, layout, problem };
    } catch (thrown) {
      return { table: [], layout: null, problem: (thrown as Error).message };
    }
  }, [settled, fields, chosen]);

  const dates = useMemo(() => {
    if (!layout) return { order: "day" as const, unsure: false };
    const columns = layout.fields.flatMap((f, i) =>
      f && dateFields.includes(f) ? [i] : [],
    );
    return dateOrderOf(
      layout.rows.flatMap(({ cells }) => columns.map((i) => cells[i] ?? "")),
    );
  }, [layout, dateFields]);
  const order = pickedOrder ?? dates.order;

  // Nothing can be read until at least one column is known.
  const mapped = layout?.fields.some(Boolean) ?? false;
  const rows = useMemo(
    () =>
      layout && mapped && !problem && !waiting
        ? read(layout, {
            order,
            today: today(),
            choices,
            idFor(key) {
              const id = ids.current.get(key) ?? crypto.randomUUID();
              ids.current.set(key, id);
              return id;
            },
          })
        : [],
    [layout, mapped, problem, waiting, read, order, choices],
  );
  const going = rows.filter((r) => isIncluded(r, choices));
  const toFix = going.filter((r) => r.problems.length > 0);
  const toCheck = going.filter((r) => !r.problems.length && r.notes.length > 0);
  const left = rows.filter((r) => !r.saved && !isIncluded(r, choices));
  const shown = show === "fix" ? toFix : show === "check" ? toCheck : rows;
  const unused =
    layout?.names.filter(
      (_, i) => !layout.fields[i] && layout.rows.some(({ cells }) => cells[i]),
    ) ?? [];
  const saving = progress !== null;

  function choose(which: readonly R[], included: boolean) {
    const next = new Map(choices);
    for (const row of which) next.set(row.key, included);
    setChoices(next);
  }

  function replaceText(next: string) {
    setText(next);
    setDone(null);
    setFailed(false);
    setShow("all");
  }

  async function openFile(file: File | null) {
    setFileProblem(null);
    if (!file) return;
    try {
      const read = decodeText(new Uint8Array(await file.arrayBuffer()));
      setPickedOrder(null);
      replaceText(read);
    } catch (thrown) {
      setFileProblem((thrown as Error).message);
    }
  }

  function downloadBlank() {
    const headings = fields.map(({ label }) =>
      label.includes(",") ? `"${label}"` : label,
    );
    const url = URL.createObjectURL(
      new Blob([`${headings.join(",")}\r\n`], { type: "text/csv" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = template;
    a.click();
    URL.revokeObjectURL(url);
  }

  /** Writes a fixed row back into the box, with a new column for anything it had no place for. */
  function fixRow(row: R, values: Partial<Record<F, string>>) {
    if (!layout) return;
    const names = [...layout.names];
    const used = [...layout.fields];
    const cells = names.map((_, i) => table[row.line - 1][i] ?? "");
    for (const [key, value] of Object.entries(values) as [F, string][]) {
      let at = used.indexOf(key);
      if (at < 0) {
        if (!value.trim()) continue;
        at = names.length;
        names.push(
          layout.heading === null
            ? `Column ${at + 1}`
            : fields.find((f) => f.field === key)!.label,
        );
        used.push(key);
      }
      cells[at] = value.trim();
    }
    const next = table.map((old, i) =>
      i === row.line - 1
        ? cells
        : i + 1 === layout.heading
          ? names.map((name, at) => (at < old.length ? old[at] : name))
          : old,
    );
    setChosen({
      headings: headingsOf({ heading: layout.heading, names }),
      fields: used,
    });
    setText(tableText(next));
    setEditing(null);
  }

  async function submit() {
    setFailed(false);
    setProgress(0);
    try {
      await save(going, setProgress);
    } catch {
      setFailed(true);
      setProgress(null);
      return;
    }
    setProgress(null);
    setDone({
      count: going.length,
      left: left.map((r) => `Row ${r.line}${r.title ? `: ${r.title}` : ""}`),
    });
    setText("");
    setChoices(new Map());
    ids.current.clear();
    requestAnimationFrame(() => doneRef.current?.focus());
  }

  return (
    <div className="page">
      <PageHeader back={back} title={title} description={description} />
      {error && <Alert tone="danger">{error}</Alert>}
      <div ref={doneRef} tabIndex={-1} className="bulk-done">
        {done && (
          <Alert tone="success" role="status">
            Added {counted(done.count, noun)}.{" "}
            {done.left.length > 0 && (
              <>
                {counted(done.left.length, ["row was", "rows were"])} left out:{" "}
                {done.left.join("; ")}.
              </>
            )}
          </Alert>
        )}
        {done && (
          <div>
            <ButtonLink variant="primary" href={back.href}>
              See your {back.label.toLowerCase()}
            </ButtonLink>
          </div>
        )}
      </div>
      <Panel>
        <PanelBody>
          <TextArea
            label="Paste your rows"
            hint="Copy them from Excel, Numbers or Google Sheets, with the headings. Nothing is saved until you press Add."
            rows={6}
            spellCheck={false}
            autoComplete="off"
            className="bulk-text"
            value={text}
            disabled={saving}
            onChange={(e) => replaceText(e.target.value)}
          />
          <FileInput
            label="Or pick a CSV file"
            accept=".csv,.tsv,.txt,text/csv,text/plain,text/tab-separated-values"
            disabled={saving}
            error={fileProblem ?? undefined}
            onChange={(file) => void openFile(file)}
          />
          <div>
            <Button
              variant="text"
              size="sm"
              leadingIcon={Download}
              onClick={downloadBlank}
            >
              Download a blank sheet to fill in
            </Button>
          </div>
        </PanelBody>
      </Panel>
      {problem && <Alert tone="danger">{problem}</Alert>}
      {text && waiting && (
        <Inline gap="3" align="center" role="status">
          <Spinner size="sm" decorative />
          <Text tone="muted">{waiting}</Text>
        </Inline>
      )}
      {layout && layout.rows.length > 0 && !problem && (
        <Panel>
          <PanelHeading
            title="Columns"
            actions={
              mapped && (
                <Button
                  variant="secondary"
                  size="sm"
                  aria-expanded={showColumns}
                  onClick={() => setShowColumns(!showColumns)}
                >
                  {showColumns ? "Done" : "Change"}
                </Button>
              )
            }
          />
          <PanelBody>
            {layout.heading === null && (
              <Text>
                The first row doesn't name the columns, so say what each one is.
              </Text>
            )}
            {layout.above.length > 0 && (
              <Text>
                Not read, because{" "}
                {layout.above.length === 1 ? "it's" : "they're"} above the
                headings: row {layout.above.join(", ")}.
              </Text>
            )}
            {unused.length > 0 && layout.heading !== null && (
              <Text>
                Not used: {unused.join(", ")}. Press Change if one should be.
              </Text>
            )}
            {mapped && !showColumns && (
              <Text variant="caption" tone="muted">
                {layout.names
                  .flatMap((name, i) => {
                    const field = fields.find(
                      (f) => f.field === layout.fields[i],
                    );
                    if (!field) return [];
                    return name.toLowerCase() === field.label.toLowerCase()
                      ? name
                      : `${name} is ${field.label.toLowerCase()}`;
                  })
                  .join(" · ")}
              </Text>
            )}
            {(showColumns || !mapped) && (
              <Grid minItemWidth="13rem" gap="4">
                {layout.names.map((name, i) => {
                  const example = layout.rows.find(({ cells }) => cells[i]);
                  return (
                    <Select
                      key={i}
                      label={name}
                      hint={
                        example ? `Like “${example.cells[i]}”` : "It's empty."
                      }
                      disabled={saving}
                      value={layout.fields[i] ?? NOT_USED}
                      onChange={(value) => {
                        // Keeps the list open while the rest are chosen.
                        setShowColumns(true);
                        setChosen({
                          headings: headingsOf(layout),
                          fields: assignColumn(
                            layout.fields,
                            i,
                            value === NOT_USED ? null : (value as F),
                          ),
                        });
                      }}
                      options={[
                        { value: NOT_USED, label: "Not used" },
                        ...fields.map((f) => ({
                          value: f.field as string,
                          label: f.label,
                        })),
                      ]}
                    />
                  );
                })}
              </Grid>
            )}
            {(dates.unsure || pickedOrder) && (
              <Inline gap="3" align="center" wrap>
                <Text>Dates like 3/4/2025 mean</Text>
                <SegmentedControl
                  aria-label="Dates like 3/4/2025 mean"
                  value={order}
                  onChange={(next) => setPickedOrder(next as DateOrder)}
                  options={[
                    { value: "day", label: "3 April" },
                    { value: "month", label: "4 March" },
                  ]}
                />
              </Inline>
            )}
          </PanelBody>
        </Panel>
      )}
      {rows.length > 0 && (
        <>
          <Inline gap="3" align="center" wrap>
            <Text role="status">
              {counted(rows.length, ["row", "rows"])} read.{" "}
              {toFix.length > 0 &&
                `${toFix.length} ${toFix.length === 1 ? "needs" : "need"} fixing. `}
              {toCheck.length > 0 &&
                `${toCheck.length} had something filled in, so check ${toCheck.length === 1 ? "it" : "them"}. `}
              {left.length > 0 && `${left.length} left out.`}
            </Text>
            {toFix.length + toCheck.length > 0 && (
              <SegmentedControl
                aria-label="Show"
                value={show}
                onChange={(next) => setShow(next as Show)}
                options={[
                  { value: "all", label: "All" },
                  { value: "fix", label: `To fix (${toFix.length})` },
                  { value: "check", label: `To check (${toCheck.length})` },
                ]}
              />
            )}
          </Inline>
          <Table
            ariaLabel="Rows to add"
            className="bulk-table"
            rows={shown}
            getRowId={(row) => row.key}
            stickyHeader={false}
            emptyState={<Text tone="muted">None left.</Text>}
            columns={[
              {
                id: "row",
                header: "Row",
                primary: true,
                cell: (row) => (
                  <span className="bulk-name">
                    <Text as="span" tone="muted" tabular>
                      {row.line}
                    </Text>
                    <Text as="span" weight="semibold">
                      {row.title || "No name"}
                    </Text>
                  </span>
                ),
              },
              {
                id: "what",
                header: "Details",
                cell: (row) => row.what.join(" · "),
              },
              {
                id: "date",
                header: "Date",
                cell: (row) => (row.date ? showDate(row.date) : "None"),
              },
              {
                id: "amount",
                header: amountLabel,
                align: "end",
                cell: (row) => row.amount || "None",
              },
              {
                id: "check",
                header: "Check",
                cell: (row) => {
                  const included = isIncluded(row, choices);
                  const { tone, label } = badgeFor(row, included);
                  return (
                    <span className="bulk-check">
                      <Badge tone={tone} size="sm">
                        {label}
                      </Badge>
                      {row.twin && <span>{row.twin}</span>}
                      {!row.saved &&
                        row.problems.map((p) => (
                          <span key={p.text} className="bulk-problem">
                            {p.text}
                          </span>
                        ))}
                      {!row.saved &&
                        row.notes.map((note) => <span key={note}>{note}</span>)}
                    </span>
                  );
                },
              },
            ]}
            rowActions={(row) => {
              if (row.saved) return null;
              const included = isIncluded(row, choices);
              const which = `row ${row.line}`;
              return (
                <span className="bulk-actions">
                  <Button
                    variant="secondary"
                    size="sm"
                    aria-label={`Edit ${which}`}
                    disabled={saving}
                    onClick={() => setEditing(row)}
                  >
                    Edit
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={`${included ? "Leave out" : "Put back"} ${which}`}
                    disabled={saving}
                    onClick={() => choose([row], !included)}
                  >
                    {included ? "Leave out" : "Put back"}
                  </Button>
                </span>
              );
            }}
          />
          {failed && (
            <Alert tone="danger">
              Not everything could be saved. What was added is marked Added.
              Check your connection and press Add again for the rest.
            </Alert>
          )}
          {saving && (
            <ProgressBar
              label="Saving"
              value={progress}
              max={going.length}
              valueLabel={`${progress} of ${going.length}`}
              showValue
            />
          )}
          <Inline gap="3" align="center" wrap className="form-actions">
            <Button
              variant="primary"
              loading={saving}
              disabled={toFix.length > 0 || going.length === 0}
              onClick={() => void submit()}
            >
              {saving ? "Saving…" : `Add ${counted(going.length, noun)}`}
            </Button>
            {toFix.length > 0 && (
              <>
                <Button
                  variant="secondary"
                  onClick={() => {
                    choose(toFix, false);
                    setShow("all");
                  }}
                >
                  Leave out the {counted(toFix.length, ["row", "rows"])} to fix
                </Button>
                <Text tone="muted">
                  Fix or leave out every row marked Fix first.
                </Text>
              </>
            )}
          </Inline>
        </>
      )}
      {editing && layout && (
        <EditRow
          row={editing}
          fields={fields.filter(
            ({ field }) =>
              layout.fields.includes(field) ||
              editing.problems.some((p) => p.field === field),
          )}
          onSave={(values) => fixRow(editing, values)}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}

/** One row's cells as boxes, with what's wrong beside each. */
function EditRow<F extends string>({
  row,
  fields,
  onSave,
  onClose,
}: {
  row: ReadRow<F>;
  fields: readonly Field<F>[];
  onSave: (values: Partial<Record<F, string>>) => void;
  onClose: () => void;
}) {
  const [values, setValues] = useState<Partial<Record<F, string>>>(row.cells);
  const general = row.problems.filter((p) => p.field === null);
  function submit(event: FormEvent) {
    event.preventDefault();
    onSave(values);
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={`Edit row ${row.line}`}
      description="This changes the row here, not your spreadsheet."
      size="md"
    >
      <Form onSubmit={submit}>
        {general.map((p) => (
          <Alert key={p.text} tone="danger">
            {p.text}
          </Alert>
        ))}
        <Grid minItemWidth="13rem" gap="4">
          {fields.map(({ field, label }) => (
            <TextField
              key={field}
              label={label}
              autoComplete="off"
              value={values[field] ?? ""}
              onChange={(e) =>
                setValues({ ...values, [field]: e.target.value })
              }
              // It goes once the box is changed, and the row is checked again on saving.
              error={
                (values[field] ?? "") === (row.cells[field] ?? "")
                  ? row.problems.find((p) => p.field === field)?.text
                  : undefined
              }
            />
          ))}
        </Grid>
        <Inline gap="3" align="center" className="form-actions">
          <Button type="submit" variant="primary">
            Update row
          </Button>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
        </Inline>
      </Form>
    </Dialog>
  );
}
