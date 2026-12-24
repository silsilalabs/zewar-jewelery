// The two small forms on an investment's page: something bought, sold or paid out, and
// today's price.
import { useState } from "react";
import type { FormEvent } from "react";
import {
  Alert,
  Button,
  DatePicker,
  Dialog,
  Form,
  Inline,
  SegmentedControl,
} from "@silsilalabs/ui";
import {
  ONE_UNIT,
  PRICE_PLACES,
  UNIT_PLACES,
  decimalText,
  entriesProblem,
  entryName,
  fixedRate,
  parseDecimal,
  propertyEntryTypes,
} from "../holdings.ts";
import type { Entry, EntryType, Holding } from "../holdings.ts";
import {
  DecimalField,
  PRICE_ERROR,
  RATE_ERROR,
  RateField,
  focusProblem,
  readRate,
  today,
} from "./holdingFields.tsx";

const rateText = (holding: Holding, rate: number) =>
  fixedRate(holding.currency) === null ? decimalText(rate, PRICE_PLACES) : "";

function Actions({
  saving,
  onClose,
}: {
  saving: boolean;
  onClose: () => void;
}) {
  return (
    <Inline gap="3" align="center" className="form-actions">
      <Button type="submit" variant="primary" loading={saving}>
        {saving ? "Saving…" : "Save"}
      </Button>
      <Button variant="ghost" onClick={onClose}>
        Cancel
      </Button>
    </Inline>
  );
}

/** Whether the price is new enough to stand for today's, over a weekend or a holiday. */
const isRecent = ({ price, priceAt }: Holding) =>
  price !== null &&
  priceAt !== null &&
  Date.now() - Date.parse(priceAt) < 4 * 24 * 60 * 60 * 1000;

type EntryProblems = Partial<
  Record<"date" | "units" | "price" | "fee" | "rate" | "whole", string>
>;

/** What the amounts are called for each kind of record. */
function entryWording(
  type: EntryType,
  property: boolean,
  currency: string,
): { price: string; hint?: string; fee?: string } {
  if (type === "cost")
    return {
      price: `Amount (${currency})`,
      hint: "Money put in since you bought it, such as a renovation. It adds to what you paid.",
    };
  if (property)
    return type === "dividend"
      ? {
          price: `Rent received (${currency})`,
          fee: `Costs taken off (${currency})`,
        }
      : type === "buy"
        ? {
            price: `Price paid (${currency})`,
            fee: `Buying costs (${currency})`,
          }
        : {
            price: `Price it sold for (${currency})`,
            fee: `Selling costs (${currency})`,
          };
  return type === "dividend"
    ? {
        price: `Amount before tax (${currency})`,
        fee: `Tax taken (${currency})`,
      }
    : {
        price: `Price of one unit (${currency})`,
        hint:
          type === "buy"
            ? "Enter 0 for bonus shares, or the extra shares from a split."
            : undefined,
        fee: `Fees (${currency})`,
      };
}

export function EntryDialog({
  holding,
  entry,
  onSave,
  onClose,
}: {
  holding: Holding;
  /** The one being changed, or null for a new one. */
  entry: Entry | null;
  onSave: (entry: Entry) => Promise<void>;
  onClose: () => void;
}) {
  const property = holding.kind === "property";
  const types: EntryType[] = property
    ? propertyEntryTypes(holding.entries.filter((e) => e.id !== entry?.id))
    : ["buy", "sell", "dividend"];
  const [type, setType] = useState<EntryType>(entry?.type ?? types[0]);
  const [date, setDate] = useState<string | null>(entry?.date ?? today());
  const [units, setUnits] = useState(
    entry?.units ? decimalText(entry.units, UNIT_PLACES) : "",
  );
  const paid = entry?.price ?? entry?.amount ?? null;
  // Null until something is typed, so a suggestion can come and go with the date.
  const [typed, setTyped] = useState<string | null>(
    paid === null ? null : decimalText(paid, PRICE_PLACES),
  );
  const [fee, setFee] = useState(
    entry?.fee ? decimalText(entry.fee, PRICE_PLACES) : "",
  );
  const [rate, setRate] = useState(
    rateText(holding, entry?.rate ?? holding.rate),
  );
  const [problems, setProblems] = useState<EntryProblems>({});
  const [saving, setSaving] = useState(false);
  const amount = type === "dividend" || type === "cost";
  const wording = entryWording(type, property, holding.currency);
  const { currency } = holding;
  // Something bought today cost about today's price. On any other day it didn't.
  const suggested =
    type === "buy" && !property && date === today() && isRecent(holding)
      ? decimalText(holding.price!, PRICE_PLACES)
      : "";
  const price = typed ?? suggested;

  async function submit(event: FormEvent) {
    event.preventDefault();
    const found: EntryProblems = {};
    const readUnits = amount
      ? null
      : property
        ? ONE_UNIT
        : parseDecimal(units, UNIT_PLACES);
    const readPrice = parseDecimal(price, PRICE_PLACES);
    const readFee =
      wording.fee && fee.trim() ? parseDecimal(fee, PRICE_PLACES) : 0;
    const knownRate = readRate(currency, rate);
    if (!date) found.date = "Choose the date.";
    else if (date > today()) found.date = "That date is in the future.";
    if (!amount && !readUnits)
      found.units = "Enter how many units, like 10 or 2.5.";
    if (readPrice === null)
      found.price = amount ? "Enter an amount, like 12.50." : PRICE_ERROR;
    if (readFee === null)
      found.fee = "Enter an amount, like 5, or leave it empty.";
    if (knownRate === null) found.rate = RATE_ERROR;
    if (Object.keys(found).length === 0) {
      const next: Entry = {
        id: entry?.id ?? crypto.randomUUID(),
        type,
        date: date!,
        units: readUnits,
        price: amount ? null : readPrice,
        amount: amount ? readPrice : null,
        fee: readFee!,
        rate: knownRate!,
        created: entry?.created ?? new Date().toISOString(),
      };
      const whole = entriesProblem([
        ...holding.entries.filter((e) => e.id !== next.id),
        next,
      ]);
      if (whole) found.whole = whole;
      else {
        setProblems({});
        setSaving(true);
        try {
          await onSave(next);
          onClose();
        } catch {
          setSaving(false);
          setProblems({ whole: "This couldn't be saved. Try again." });
        }
        return;
      }
    }
    setProblems(found);
    focusProblem();
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={entry ? "Edit this record" : "Add a record"}
      description={holding.name}
      size="sm"
    >
      <Form onSubmit={submit}>
        <SegmentedControl
          aria-label="What happened"
          fullWidth
          value={type}
          onChange={setType}
          options={types.map((value) => ({
            value,
            label: entryName(holding.kind, value),
          }))}
        />
        <DatePicker
          label="Date"
          value={date}
          onChange={setDate}
          error={problems.date}
        />
        {!amount && !property && (
          <DecimalField
            label="Units"
            hint="Parts of a unit are fine."
            value={units}
            onChange={setUnits}
            error={problems.units}
          />
        )}
        <DecimalField
          label={wording.price}
          hint={
            typed === null && suggested
              ? "The latest price. Change it to what you paid."
              : wording.hint
          }
          value={price}
          onChange={setTyped}
          error={problems.price}
        />
        {wording.fee && (
          <DecimalField
            label={wording.fee}
            optional
            value={fee}
            onChange={setFee}
            error={problems.fee}
          />
        )}
        <RateField
          currency={currency}
          value={rate}
          onChange={setRate}
          error={problems.rate}
          when="that day"
        />
        {problems.whole && <Alert tone="danger">{problems.whole}</Alert>}
        <Actions saving={saving} onClose={onClose} />
      </Form>
    </Dialog>
  );
}

export function PriceDialog({
  holding,
  onSave,
  onClose,
}: {
  holding: Holding;
  onSave: (holding: Holding) => Promise<void>;
  onClose: () => void;
}) {
  const what = holding.kind === "property" ? "value" : "price";
  const [price, setPrice] = useState(
    holding.price === null ? "" : decimalText(holding.price, PRICE_PLACES),
  );
  const [rate, setRate] = useState(rateText(holding, holding.rate));
  const [problems, setProblems] = useState<
    Partial<Record<"price" | "rate" | "whole", string>>
  >({});
  const [saving, setSaving] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const readPrice = parseDecimal(price, PRICE_PLACES);
    const knownRate = readRate(holding.currency, rate);
    if (readPrice === null || knownRate === null) {
      setProblems({
        ...(readPrice === null ? { price: PRICE_ERROR } : {}),
        ...(knownRate === null ? { rate: RATE_ERROR } : {}),
      });
      return focusProblem();
    }
    setProblems({});
    setSaving(true);
    try {
      await onSave({
        ...holding,
        price: readPrice,
        priceAt: new Date().toISOString(),
        priceSource: "typed",
        rate: knownRate,
      });
      onClose();
    } catch {
      setSaving(false);
      setProblems({ whole: `The ${what} couldn't be saved. Try again.` });
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={`Update the ${what}`}
      description={holding.name}
      size="sm"
    >
      <Form onSubmit={submit}>
        <DecimalField
          label={
            what === "value"
              ? `What it would sell for today (${holding.currency})`
              : `Price of one unit now (${holding.currency})`
          }
          value={price}
          onChange={setPrice}
          error={problems.price}
        />
        <RateField
          currency={holding.currency}
          value={rate}
          onChange={setRate}
          error={problems.rate}
          when="today"
        />
        {problems.whole && <Alert tone="danger">{problems.whole}</Alert>}
        <Actions saving={saving} onClose={onClose} />
      </Form>
    </Dialog>
  );
}
