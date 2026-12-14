import { useState } from "react";
import {
  BOARD_KARATS,
  formatMoney,
  karatRate,
  parseMoney,
  PURITY,
} from "../gold.ts";
import type { Karat } from "../gold.ts";
import type { RatesState } from "../useRates.ts";
import { RatesStrip } from "./RatesStrip.tsx";

export function RatesPage({ rates }: { rates: RatesState }) {
  return (
    <main className="wrap content">
      <p className="eyebrow">Rates</p>
      <h1 id="page-title" tabIndex={-1}>
        Gold rates
      </h1>
      <p>
        Zewar values gold at the live spot price for fine gold, scaled by each
        karat's purity. Jewellers buy and sell a little either side of it. To
        value your pieces at the rate a jeweller quotes you, enter it below; it
        replaces spot for that karat until you clear it.
      </p>
      <RatesStrip rates={rates} />
      <section className="panel" aria-labelledby="board-title">
        <div className="panel-heading">
          <h2 id="board-title">Your jeweller's rates</h2>
        </div>
        <div className="panel-body form-grid">
          {BOARD_KARATS.map((karat) => (
            <BoardRate key={karat} karat={karat} rates={rates} />
          ))}
        </div>
      </section>
    </main>
  );
}

function BoardRate({ karat, rates }: { karat: Karat; rates: RatesState }) {
  const saved = rates.manual[karat];
  const [text, setText] = useState(saved ? (saved / 100).toFixed(2) : "");
  const [problem, setProblem] = useState<string | null>(null);
  const spot = rates.spot ? karatRate(rates.spot.filsPerFineGram, karat) : null;
  function commit() {
    const fils = parseMoney(text);
    if (text.trim() && (fils === null || fils === 0)) {
      setProblem("Enter AED per gram, like 412.50.");
      return;
    }
    setProblem(null);
    rates.setManual(karat, fils);
  }
  return (
    <div className="field">
      <label htmlFor={`rate-${karat}`}>{karat}K per gram (AED)</label>
      <input
        id={`rate-${karat}`}
        inputMode="decimal"
        value={text}
        placeholder={spot ? (spot / 100).toFixed(2) : ""}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        aria-invalid={problem ? true : undefined}
      />
      <span className={problem ? "field-error" : "hint"}>
        {problem ??
          `${(PURITY[karat] * 1000).toFixed(0)} fine.${spot ? ` Spot gives ${formatMoney(spot)}.` : ""}${saved ? " Clear to go back to spot." : ""}`}
      </span>
    </div>
  );
}
