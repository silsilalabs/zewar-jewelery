// The boxes an investment's forms share, and how what's typed in them is read.
import { TextField } from "@silsilalabs/ui";
import { PRICE_PLACES, fixedRate, parseDecimal } from "../holdings.ts";

/** Today as YYYY-MM-DD where the person is. */
export function today(): string {
  const now = new Date();
  const two = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}

export function DecimalField(
  props: Omit<React.ComponentProps<typeof TextField>, "onChange"> & {
    onChange: (text: string) => void;
  },
) {
  return (
    <TextField
      inputMode="decimal"
      tabular
      autoComplete="off"
      {...props}
      onChange={(e) => props.onChange(e.target.value)}
    />
  );
}

/** Asks for the exchange rate, only for a currency whose rate against the dirham moves. */
export function RateField({
  currency,
  value,
  onChange,
  error,
  when,
}: {
  currency: string;
  value: string;
  onChange: (text: string) => void;
  error?: string;
  when: "today" | "that day";
}) {
  if (!/^[A-Z]{3}$/.test(currency) || fixedRate(currency) !== null) return null;
  return (
    <DecimalField
      label={`Dirhams for 1 ${currency}`}
      hint={`The exchange rate ${when}.`}
      value={value}
      onChange={onChange}
      error={error}
    />
  );
}

/** The rate for a currency: the fixed one, or what was typed. Null when that isn't a rate. */
export function readRate(currency: string, text: string): number | null {
  return fixedRate(currency) ?? (parseDecimal(text, PRICE_PLACES) || null);
}

export const PRICE_ERROR = "Enter a price, like 12.50.";
export const RATE_ERROR = "Enter the exchange rate, like 4.02.";

/** Moves to the first box marked wrong, inside a dialog when one is open. */
export function focusProblem() {
  requestAnimationFrame(() =>
    (document.querySelector("[role='dialog']") ?? document)
      .querySelector<HTMLElement>(
        "[aria-invalid='true'], [data-invalid] [role='spinbutton']",
      )
      ?.focus(),
  );
}
