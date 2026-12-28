import { useCallback, useMemo } from "react";
import type { Layout } from "../bulk/columns.ts";
import {
  HOLDING_FIELDS,
  byTicker,
  groupEntries,
  readHoldings,
} from "../bulk/holdings.ts";
import type { HoldingField, HoldingRow } from "../bulk/holdings.ts";
import { hrefFor } from "../settings.ts";
import type { HoldingsState } from "../useHoldings.ts";
import { useStocks } from "../useStocks.ts";
import { BulkAdd } from "./BulkAdd.tsx";
import type { ReadOptions } from "./BulkAdd.tsx";

const DATES: HoldingField[] = ["date"];

export function ManyInvestments({ holdings }: { holdings: HoldingsState }) {
  const existing = holdings.holdings;
  const { all, failed, loading } = useStocks();
  const listed = useMemo(() => byTicker(all), [all]);
  const read = useCallback(
    (layout: Layout<HoldingField>, options: ReadOptions) =>
      readHoldings(layout, { ...options, listed, existing: existing ?? [] }),
    [existing, listed],
  );
  return (
    <BulkAdd<HoldingField, HoldingRow>
      title="Add many investment records"
      description="Paste what you bought, sold and were paid in dividends, for stocks and ETFs. Property is added on its own."
      back={{ href: hrefFor({ name: "investments" }), label: "Investments" }}
      noun={["record", "records"]}
      fields={HOLDING_FIELDS}
      dateFields={DATES}
      amountLabel="Price or amount"
      template="investments.csv"
      waiting={
        !existing
          ? "Loading your investments…"
          : loading
            ? "Loading the stock list…"
            : null
      }
      error={
        holdings.error ??
        (failed
          ? "The full stock list couldn't be loaded, so give each ticker a currency and a name."
          : null)
      }
      read={read}
      save={(rows, onSaved) =>
        holdings.addEntries(
          groupEntries(rows, new Map(rows.map((r) => [r.key, true]))),
          onSaved,
        )
      }
    />
  );
}
