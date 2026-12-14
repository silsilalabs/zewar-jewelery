import { useEffect, useState } from "react";
import { formatGrams, formatMoney } from "../metals.ts";
import { product } from "../product.ts";
import type { PiecesState } from "../usePieces.ts";
import type { RatesState } from "../useRates.ts";
import { Money } from "../ui.tsx";
import { NISAB_GRAMS, readZakatSettings, zakatEstimate } from "../zakat.ts";
import type { ZakatSettings } from "../zakat.ts";

const SETTINGS_KEY = `${product.storagePrefix}-zakat`;

function loadSettings(): ZakatSettings {
  try {
    return readZakatSettings(
      JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? "null"),
    );
  } catch {
    return readZakatSettings(null);
  }
}

export function ZakatPage({
  pieces,
  rates,
  demo = false,
}: {
  pieces: PiecesState;
  rates: RatesState;
  /** In the demo, choices start from the defaults and aren't saved. */
  demo?: boolean;
}) {
  const [settings, setSettings] = useState(() =>
    demo ? readZakatSettings(null) : loadSettings(),
  );
  useEffect(() => {
    if (demo) return;
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // Private browsing: the choice lasts until the page closes.
    }
  }, [settings, demo]);

  const list = pieces.pieces;
  const z =
    list && rates.rates ? zakatEstimate(list, rates.rates, settings) : null;

  return (
    <div className="page">
      <div className="page-heading">
        <div>
          <h1 id="page-title" tabIndex={-1}>
            Zakat on your gold and silver
          </h1>
        </div>
      </div>
      <p>
        An estimate of zakat on the gold and silver in {product.name}, at
        today's prices. It is arithmetic, not a religious ruling. Scholars
        differ on the nisab and on jewellery that is worn, so both are your
        choice below. Ask someone you trust if you're unsure.
      </p>

      <section className="panel" aria-labelledby="zakat-choices">
        <div className="panel-heading">
          <h2 id="zakat-choices">Your choices</h2>
        </div>
        <div className="panel-body form-grid">
          <fieldset className="field choice-group">
            <legend>Nisab standard</legend>
            <label className="choice">
              <input
                type="radio"
                name="nisab"
                checked={settings.nisab === "gold"}
                onChange={() => setSettings({ ...settings, nisab: "gold" })}
              />
              Gold: {NISAB_GRAMS.gold} g of fine gold
            </label>
            <label className="choice">
              <input
                type="radio"
                name="nisab"
                checked={settings.nisab === "silver"}
                onChange={() => setSettings({ ...settings, nisab: "silver" })}
              />
              Silver: {NISAB_GRAMS.silver} g of fine silver
            </label>
            <span className="hint">
              The silver nisab is much lower, so more people reach it.
            </span>
          </fieldset>
          <fieldset className="field choice-group">
            <legend>Jewellery you wear</legend>
            <label className="choice">
              <input
                type="checkbox"
                checked={settings.includeJewellery}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    includeJewellery: e.target.checked,
                  })
                }
              />
              Count it
            </label>
            <span className="hint">
              Coins, bars and pieces marked as kept for savings always count.
            </span>
          </fieldset>
        </div>
      </section>

      {list === null ? (
        <p role="status">Loading your pieces…</p>
      ) : !rates.rates ? (
        <p className="warning-text">
          There's no gold or silver price yet. Refresh the live prices or{" "}
          <a href="#/rates">add your own rate</a>.
        </p>
      ) : (
        z && (
          <section className="panel" aria-labelledby="zakat-result">
            <div className="panel-body">
              <h2 id="zakat-result" className="sr-only">
                Estimate
              </h2>
              <div className="stats">
                <div className="stat hero">
                  <span className="stat-label">Zakat estimate</span>
                  <span className="stat-value">
                    {z.due === null ? "Unknown" : <Money fils={z.due} />}
                  </span>
                </div>
                <div className="stat">
                  <span className="stat-label">Gold and silver counted</span>
                  <span className="stat-value">
                    <Money fils={z.total} />
                  </span>
                </div>
                <div className="stat">
                  <span className="stat-label">Nisab today</span>
                  <span className="stat-value">
                    {z.nisabValue === null ? (
                      "No price"
                    ) : (
                      <Money fils={z.nisabValue} />
                    )}
                  </span>
                </div>
              </div>
              <p>
                {z.reachesNisab === null
                  ? `There's no ${settings.nisab} price today, so the nisab can't be worked out. Refresh the live prices or add your own 24K or 999 rate.`
                  : z.reachesNisab
                    ? `Your gold and silver are above the nisab, so the estimate is 2.5% of ${formatMoney(z.total)}.`
                    : "Your gold and silver are below the nisab, so on these alone nothing is due."}
              </p>
              {z.lines.length > 0 && (
                <ul className="plain-list">
                  {z.lines.map((line) => (
                    <li key={line.metal}>
                      {line.metal === "gold" ? "Gold" : "Silver"}: {line.count}{" "}
                      {line.count === 1 ? "piece" : "pieces"},{" "}
                      {formatGrams(Math.round(line.fineGrams * 1000))} fine,{" "}
                      {formatMoney(line.value)}
                    </li>
                  ))}
                </ul>
              )}
              {z.unpriced > 0 && (
                <p className="small warning-text">
                  {z.unpriced}{" "}
                  {z.unpriced === 1 ? "piece isn't" : "pieces aren't"} counted
                  because there's no rate for its purity.{" "}
                  <a href="#/rates">Add your own rate</a>.
                </p>
              )}
              {z.excludedJewellery > 0 && (
                <p className="small muted">
                  {z.excludedJewellery} worn{" "}
                  {z.excludedJewellery === 1 ? "piece is" : "pieces are"} left
                  out, as you chose.
                </p>
              )}
              <p className="small muted">
                Zakat is due once a full lunar year (hawl) has passed with your
                wealth at or above the nisab. Cash, savings, shares and money
                owed to you count toward the nisab too, so the full figure may
                be higher than this. Stones and making charges are left out:
                this counts the metal only, at today's price for each piece's
                purity.
              </p>
            </div>
          </section>
        )
      )}
    </div>
  );
}
