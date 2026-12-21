import { useState } from "react";
import {
  Grid,
  MoneyField,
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
  purityRate,
  rateKey,
} from "../metals.ts";
import type { Metal, Standard } from "../metals.ts";
import type { RatesState } from "../useRates.ts";
import { PageHeader } from "../ui.tsx";
import { RatesStrip } from "./RatesStrip.tsx";

export function RatesPage({ rates }: { rates: RatesState }) {
  return (
    <div className="page">
      <PageHeader title="Metal rates" />
      <Text>
        Zewar values each metal at its live price for fine metal, scaled by the
        piece's purity. Jewellers and bullion dealers buy and sell a little
        either side of it. To value your pieces at the rate a shop quotes you,
        enter it below; it replaces the live price for that purity until you
        clear it.
      </Text>
      <RatesStrip rates={rates} />
      {METALS.map((metal) => (
        <Panel key={metal} aria-labelledby={`board-${metal}`}>
          <PanelHeading
            title={
              <span id={`board-${metal}`}>
                Your {METAL_NAMES[metal].toLowerCase()} rates
              </span>
            }
          />
          <PanelBody>
            <Grid minItemWidth="15rem" gap="4">
              {STANDARDS[metal].map((standard) => (
                <BoardRate
                  key={standard.fineness}
                  metal={metal}
                  standard={standard}
                  rates={rates}
                />
              ))}
            </Grid>
          </PanelBody>
        </Panel>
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
  // The rate is typed as AED a gram and kept in fils until the field is left.
  const [fils, setFils] = useState<number | null>(saved ?? null);
  const [problem, setProblem] = useState<string | null>(null);
  const live = rates.spot?.filsPerFineGram[metal];
  const spot = live ? purityRate(live, standard.fineness) : null;
  function commit() {
    if (fils === 0) {
      setProblem("Enter AED per gram, like 412.50.");
      return;
    }
    setProblem(null);
    rates.setManual(metal, standard.fineness, fils);
  }
  return (
    <MoneyField
      label={`${standard.label} per gram`}
      value={fils}
      onChange={setFils}
      onBlur={commit}
      placeholder={spot ? (spot / 100).toFixed(2) : ""}
      error={problem ?? undefined}
      hint={`${standard.fineness} fine.${spot ? ` Live price gives ${formatMoney(spot)}.` : ""}${saved ? " Clear to go back to the live price." : ""}`}
    />
  );
}
