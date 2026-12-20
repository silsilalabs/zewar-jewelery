import { Button, Panel, PanelBody, PanelHeading } from "@silsilalabs/ui";
import {
  METAL_NAMES,
  METALS,
  STANDARDS,
  formatMoney,
  rateFor,
  rateKey,
} from "../metals.ts";
import type { RatesState } from "../useRates.ts";
import { timeAgo } from "../ui.tsx";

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
              <h3 className="rate-metal-name">{METAL_NAMES[metal]}</h3>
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
                            <span className="unit">No rate yet</span>
                          ) : (
                            <>
                              {formatMoney(rate)}
                              <span className="unit"> /g</span>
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
          <p className="muted">
            {loading ? "Getting today's prices…" : "No metal prices yet."}
          </p>
        )}
        <p className="small muted" role="status">
          {spot &&
            `Live prices from ${spot.source}, updated ${timeAgo(spot.asOf)}${spot.stale ? " (the source marks them as old)" : ""}. Platinum and palladium are the last daily close.${spot.carried?.length ? ` ${spot.carried.map((m) => METAL_NAMES[m]).join(" and ")} couldn't be refreshed, so the last known price is shown.` : ""}`}{" "}
          {error && <span className="warning-text">{error} </span>}
          <a href="#/rates">Use your own shop's rates</a>
        </p>
      </PanelBody>
    </Panel>
  );
}
