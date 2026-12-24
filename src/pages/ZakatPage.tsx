import { useEffect, useState } from "react";
import {
  Alert,
  Checkbox,
  Grid,
  Inline,
  Link,
  Panel,
  PanelBody,
  PanelHeading,
  Radio,
  RadioGroup,
  Spinner,
  Stat,
  Text,
  VisuallyHidden,
} from "@silsilalabs/ui";
import { formatGrams, formatMoney } from "../metals.ts";
import { product } from "../product.ts";
import type { PiecesState } from "../usePieces.ts";
import type { RatesState } from "../useRates.ts";
import { Money, PageHeader } from "../ui.tsx";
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
      <PageHeader title="Zakat on your gold and silver" />
      <Text>
        An estimate of zakat on the gold and silver in {product.name}, at
        today's prices. It is arithmetic, not a religious ruling. Scholars
        differ on the nisab and on jewellery that is worn, so both are your
        choice below. Ask someone you trust if you're unsure.
      </Text>

      <Panel aria-labelledby="zakat-choices">
        <PanelHeading title={<span id="zakat-choices">Your choices</span>} />
        <PanelBody>
          <Grid minItemWidth="15rem" gap="5">
            <RadioGroup
              label="Nisab standard"
              hint="The silver nisab is much lower, so more people reach it."
              value={settings.nisab}
              onChange={(nisab) =>
                setSettings({ ...settings, nisab: nisab as "gold" | "silver" })
              }
            >
              <Radio
                value="gold"
                label={`Gold: ${NISAB_GRAMS.gold} g of fine gold`}
              />
              <Radio
                value="silver"
                label={`Silver: ${NISAB_GRAMS.silver} g of fine silver`}
              />
            </RadioGroup>
            <Checkbox
              label="Count jewellery you wear"
              description="Coins, bars and pieces marked as kept for savings always count."
              isSelected={settings.includeJewellery}
              onChange={(includeJewellery) =>
                setSettings({ ...settings, includeJewellery })
              }
            />
          </Grid>
        </PanelBody>
      </Panel>

      {list === null ? (
        <Inline gap="3" align="center" role="status">
          <Spinner size="sm" decorative />
          <Text tone="muted">Loading your pieces…</Text>
        </Inline>
      ) : !rates.rates ? (
        <Alert tone="warning">
          There's no gold or silver price yet. Refresh the live prices or{" "}
          <Link href="#/rates">add your own rate</Link>.
        </Alert>
      ) : (
        z && (
          <Panel aria-labelledby="zakat-result">
            <PanelBody>
              <VisuallyHidden as="div">
                <h2 id="zakat-result">Estimate</h2>
              </VisuallyHidden>
              <Grid className="stats" minItemWidth="11rem" gap="4">
                <Stat
                  hero
                  label="Zakat estimate"
                  value={
                    z.due === null ? (
                      "Unknown"
                    ) : (
                      <Money fils={z.due} size="lg" />
                    )
                  }
                />
                <Stat
                  label="Gold and silver counted"
                  value={<Money fils={z.total} size="lg" />}
                />
                <Stat
                  label="Nisab today"
                  value={
                    z.nisabValue === null ? (
                      "No price"
                    ) : (
                      <Money fils={z.nisabValue} size="lg" />
                    )
                  }
                />
              </Grid>
              <Text>
                {z.reachesNisab === null
                  ? `There's no ${settings.nisab} price today, so the nisab can't be worked out. Refresh the live prices or add your own 24K or 999 rate.`
                  : z.reachesNisab
                    ? `Your gold and silver are above the nisab, so the estimate is 2.5% of ${formatMoney(z.total)}.`
                    : "Your gold and silver are below the nisab, so on these alone nothing is due."}
              </Text>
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
                <Text variant="caption" tone="warning">
                  {z.unpriced}{" "}
                  {z.unpriced === 1 ? "piece isn't" : "pieces aren't"} counted
                  because there's no rate for its purity.{" "}
                  <Link href="#/rates">Add your own rate</Link>.
                </Text>
              )}
              {z.excludedJewellery > 0 && (
                <Text variant="caption" tone="muted">
                  {z.excludedJewellery} worn{" "}
                  {z.excludedJewellery === 1 ? "piece is" : "pieces are"} left
                  out, as you chose.
                </Text>
              )}
              <Text variant="caption" tone="muted">
                Zakat is due once a full lunar year (hawl) has passed with your
                wealth at or above the nisab. Cash, savings, shares and money
                owed to you count toward the nisab too, so the full figure may
                be higher than this. Your stocks and ETFs in {product.name}{" "}
                aren't counted here yet. Stones and making charges are left out:
                this counts the metal only, at today's price for each piece's
                purity.
              </Text>
            </PanelBody>
          </Panel>
        )
      )}
    </div>
  );
}
