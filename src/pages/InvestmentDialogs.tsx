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
  PRICE_PLACES,
  UNIT_PLACES,
  decimalText,
  entriesProblem,
  fixedRate,
  parseDecimal,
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

type EntryProblems = Partial<
  Record<"date" | "units" | "price" | "fee" | "rate" | "whole", string>
>;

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
  const [type, setType] = useState<EntryType>(entry?.type ?? "buy");
  const [date, setDate] = useState<string | null>(entry?.date ?? today());
  const [units, setUnits] = useState(
    entry?.units ? decimalText(entry.units, UNIT_PLACES) : "",
  );
  const paid = entry?.price ?? entry?.amount ?? null;
  const [price, setPrice] = useState(
    paid === null ? "" : decimalText(paid, PRICE_PLACES),
  );
  const [fee, setFee] = useState(
    entry?.fee ? decimalText(entry.fee, PRICE_PLACES) : "",
  );
  const [rate, setRate] = useState(
    rateText(holding, entry?.rate ?? holding.rate),
  );
  const [problems, setProblems] = useState<EntryProblems>({});
  const [saving, setSaving] = useState(false);
  const dividend = type === "dividend";
  const { currency } = holding;

  async function submit(event: FormEvent) {
    event.preventDefault();
    const found: EntryProblems = {};
    const readUnits = dividend ? null : parseDecimal(units, UNIT_PLACES);
    const readPrice = parseDecimal(price, PRICE_PLACES);
    const readFee = fee.trim() ? parseDecimal(fee, PRICE_PLACES) : 0;
    const knownRate = readRate(currency, rate);
    if (!date) found.date = "Choose the date.";
    else if (date > today()) found.date = "That date is in the future.";
    if (!dividend && !readUnits)
      found.units = "Enter how many units, like 10 or 2.5.";
    if (readPrice === null)
      found.price = dividend ? "Enter an amount, like 12.50." : PRICE_ERROR;
    if (readFee === null)
      found.fee = "Enter an amount, like 5, or leave it empty.";
    if (knownRate === null) found.rate = RATE_ERROR;
    if (Object.keys(found).length === 0) {
      const next: Entry = {
        id: entry?.id ?? crypto.randomUUID(),
        type,
        date: date!,
        units: readUnits,
        price: dividend ? null : readPrice,
        amount: dividend ? readPrice : null,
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
          options={[
            { value: "buy", label: "Bought" },
            { value: "sell", label: "Sold" },
            { value: "dividend", label: "Dividend" },
          ]}
        />
        <DatePicker
          label="Date"
          value={date}
          onChange={setDate}
          error={problems.date}
        />
        {!dividend && (
          <DecimalField
            label="Units"
            hint="Parts of a unit are fine."
            value={units}
            onChange={setUnits}
            error={problems.units}
          />
        )}
        <DecimalField
          label={
            dividend
              ? `Amount before tax (${currency})`
              : `Price of one unit (${currency})`
          }
          hint={
            type === "buy"
              ? "Enter 0 for bonus shares, or the extra shares from a split."
              : undefined
          }
          value={price}
          onChange={setPrice}
          error={problems.price}
        />
        <DecimalField
          label={dividend ? `Tax taken (${currency})` : `Fees (${currency})`}
          optional
          value={fee}
          onChange={setFee}
          error={problems.fee}
        />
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
      setProblems({ whole: "The price couldn't be saved. Try again." });
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title="Update the price"
      description={holding.name}
      size="sm"
    >
      <Form onSubmit={submit}>
        <DecimalField
          label={`Price of one unit now (${holding.currency})`}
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
