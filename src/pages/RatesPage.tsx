import { useState } from "react";
import {
  METAL_NAMES,
  METALS,
  STANDARDS,
  formatMoney,
  parseMoney,
  purityRate,
  rateKey,
} from "../metals.ts";
import type { Metal, Standard } from "../metals.ts";
import type { RatesState } from "../useRates.ts";
import { RatesStrip } from "./RatesStrip.tsx";

export function RatesPage({ rates }: { rates: RatesState }) {
  return (
    <div className="page">
      <div className="page-heading">
        <div>
          <h1 id="page-title" tabIndex={-1}>
            Metal rates
          </h1>
        </div>
      </div>
      <p>
        Zewar values each metal at its live price for fine metal, scaled by the
        piece's purity. Jewellers and bullion dealers buy and sell a little
        either side of it. To value your pieces at the rate a shop quotes you,
        enter it below; it replaces the live price for that purity until you
        clear it.
      </p>
      <RatesStrip rates={rates} />
      {METALS.map((metal) => (
        <section
          key={metal}
          className="panel"
          aria-labelledby={`board-${metal}`}
        >
          <div className="panel-heading">
            <h2 id={`board-${metal}`}>
              Your {METAL_NAMES[metal].toLowerCase()} rates
            </h2>
          </div>
          <div className="panel-body form-grid">
            {STANDARDS[metal].map((standard) => (
              <BoardRate
                key={standard.fineness}
                metal={metal}
                standard={standard}
                rates={rates}
              />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

function BoardRate({
  metal,
  standard,
  rates,
}: {
  metal: Metal;
  standard: Standard;
  rates: RatesState;
}) {
  const key = rateKey(metal, standard.fineness);
  const saved = rates.manual[key];
  const [text, setText] = useState(saved ? (saved / 100).toFixed(2) : "");
  const [problem, setProblem] = useState<string | null>(null);
  const live = rates.spot?.filsPerFineGram[metal];
  const spot = live ? purityRate(live, standard.fineness) : null;
  function commit() {
    const fils = parseMoney(text);
    if (text.trim() && (fils === null || fils === 0)) {
      setProblem("Enter AED per gram, like 412.50.");
      return;
    }
    setProblem(null);
    rates.setManual(metal, standard.fineness, fils);
  }
  return (
    <div className="field">
      <label htmlFor={`rate-${key}`}>{standard.label} per gram (AED)</label>
      <input
        id={`rate-${key}`}
        inputMode="decimal"
        value={text}
        placeholder={spot ? (spot / 100).toFixed(2) : ""}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        aria-invalid={problem ? true : undefined}
      />
      <span className={problem ? "field-error" : "hint"}>
        {problem ??
          `${standard.fineness} fine.${spot ? ` Live price gives ${formatMoney(spot)}.` : ""}${saved ? " Clear to go back to the live price." : ""}`}
      </span>
    </div>
  );
}
