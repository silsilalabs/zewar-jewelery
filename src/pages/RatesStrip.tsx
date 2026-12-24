import {
  Button,
  Heading,
  Link,
  Panel,
  PanelBody,
  PanelHeading,
  Text,
} from "@silsilalabs/ui";
import {
  METAL_NAMES,
  METALS,
  STANDARDS,
  formatMoney,
  rateFor,
  rateKey,
} from "../metals.ts";
import type { Metal } from "../metals.ts";
import type { Spot } from "../prices.ts";
import type { RatesState } from "../useRates.ts";
import { timeAgo } from "../ui.tsx";

const names = (metals: Metal[]) =>
  new Intl.ListFormat("en").format(metals.map((metal) => METAL_NAMES[metal]));

function whereFrom(spot: Spot): string {
  const parts = [
    `${spot.lastKnown ? "Prices" : "Live prices"} from ${spot.source}, updated ${timeAgo(spot.asOf)}${spot.stale ? " (the source marks them as old)" : ""}.`,
  ];
  if (spot.dailyClose?.length)
    parts.push(
      `${names(spot.dailyClose)} ${spot.dailyClose.length === 1 ? "is" : "are"} the last daily close.`,
    );
  if (spot.carried?.length && !spot.lastKnown)
    parts.push(
      `${names(spot.carried)} couldn't be refreshed, so the last known price is shown.`,
    );
  return parts.join(" ");
}

/** Today's per-gram rate for the purities UAE shops quote, with where it came from. */
export function RatesStrip({ rates }: { rates: RatesState }) {
  const { spot, error, loading, refresh } = rates;
  return (
    <Panel className="rates" aria-labelledby="rates-title">
      <PanelHeading
        title={<span id="rates-title">Today's rates</span>}
        actions={
          <Button
            variant="secondary"
            size="sm"
            loading={loading}
            onClick={refresh}
          >
            {loading ? "Checking…" : "Refresh"}
          </Button>
        }
      />
      <PanelBody>
        {rates.rates ? (
          METALS.map((metal) => (
            <div key={metal} className="rate-metal">
              <Heading level={3} size="body" className="rate-metal-name">
                {METAL_NAMES[metal]}
              </Heading>
              <dl className="rate-grid">
                {STANDARDS[metal]
                  .filter((s) => s.board)
                  .map((s) => {
                    const rate = rateFor(rates.rates!, metal, s.fineness);
                    return (
                      <div key={s.fineness}>
                        <dt>
                          {s.label}
                          {rates.manual[rateKey(metal, s.fineness)]
                            ? " (your rate)"
                            : ""}
                        </dt>
                        <dd>
                          {rate === null ? (
                            <Text as="span" variant="caption" tone="muted">
                              No rate yet
                            </Text>
                          ) : (
                            <>
                              {formatMoney(rate)}
                              <Text as="span" variant="caption" tone="muted">
                                {" "}
                                /g
                              </Text>
                            </>
                          )}
                        </dd>
                      </div>
                    );
                  })}
              </dl>
            </div>
          ))
        ) : (
          <Text tone="muted">
            {loading ? "Getting today's prices…" : "No metal prices yet."}
          </Text>
        )}
        <Text variant="caption" tone="muted" role="status">
          {spot && `${whereFrom(spot)} `}
          {error && (
            <Text as="span" variant="caption" tone="warning">
              {error}{" "}
            </Text>
          )}
          <Link href="#/rates">Use your own shop's rates</Link>
        </Text>
      </PanelBody>
    </Panel>
  );
}
