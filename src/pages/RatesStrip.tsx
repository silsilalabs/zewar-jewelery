import { BOARD_KARATS, formatMoney, rateFor } from "../gold.ts";
import type { RatesState } from "../useRates.ts";
import { timeAgo } from "../ui.tsx";

/** Today's per-gram rate for the karats UAE jewellers quote, with where it came from. */
export function RatesStrip({ rates }: { rates: RatesState }) {
  const { spot, error, loading, refresh } = rates;
  return (
    <section className="panel rates" aria-labelledby="rates-title">
      <div className="panel-heading">
        <h2 id="rates-title">Today's gold rate</h2>
        <button type="button" onClick={refresh} disabled={loading}>
          {loading ? "Checking…" : "Refresh"}
        </button>
      </div>
      {rates.rates ? (
        <dl className="rate-grid">
          {BOARD_KARATS.map((karat) => (
            <div key={karat}>
              <dt>
                {karat}K{rates.manual[karat] ? " (your rate)" : ""}
              </dt>
              <dd>
                {formatMoney(rateFor(rates.rates!, karat))}
                <span className="unit"> /g</span>
              </dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="muted">
          {loading ? "Getting today's price…" : "No gold price yet."}
        </p>
      )}
      <p className="small muted" role="status">
        {spot &&
          `Spot from ${spot.source}, updated ${timeAgo(spot.asOf)}${spot.stale ? " (the source marks it as old)" : ""}.`}{" "}
        {error && <span className="warning-text">{error} </span>}
        <a href="#/rates">Use your jeweller's rates</a>
      </p>
    </section>
  );
}
