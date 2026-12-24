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
import type { HoldingsState } from "../useHoldings.ts";
import type { PiecesState } from "../usePieces.ts";
import type { RatesState } from "../useRates.ts";
import { Money, PageHeader } from "../ui.tsx";
import {
  LONG_TERM_SHARE,
  NISAB_GRAMS,
  ZAKAT_GROUPS,
  readZakatSettings,
  zakatEstimate,
} from "../zakat.ts";
import type { ZakatGroup, ZakatGroupTotal, ZakatSettings } from "../zakat.ts";

const SETTINGS_KEY = `${product.storagePrefix}-zakat`;

const GROUPS: Record<ZakatGroup, { label: string; about: string }> = {
  jewellery: {
    label: "Jewellery you wear",
    about: "Gold and silver pieces, metal only",
  },
  savings: {
    label: "Coins, bars and savings",
    about: "With jewellery marked as kept for savings",
  },
  stocks: { label: "Stocks and ETFs", about: "At today's price" },
  property: {
    label: "Property to sell on",
    about: "At your own estimate",
  },
};

function groupValue({ count, value, unpriced }: ZakatGroupTotal): string {
  if (count > 0) return formatMoney(value);
  return unpriced > 0 ? "no price yet" : "none recorded";
}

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
  holdings,
  rates,
  demo = false,
}: {
  pieces: PiecesState;
  holdings: HoldingsState;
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
  const invested = holdings.holdings;
  const failed = pieces.error ?? holdings.error;
  const z =
    list && invested && rates.rates
      ? zakatEstimate(list, invested, rates.rates, settings)
      : null;
  const unpriced = (groups: readonly ZakatGroup[]) =>
    groups.reduce(
      (sum, group) =>
        sum + (z && settings.include[group] ? z.groups[group].unpriced : 0),
      0,
    );
  const unpricedPieces = unpriced(["jewellery", "savings"]);
  const unpricedHoldings = unpriced(["stocks", "property"]);

  return (
    <div className="page">
      <PageHeader title="Zakat" />
      <Text>
        An estimate of zakat on what you record in {product.name}, at today's
        prices. Tick what to count, in any mix. It is arithmetic, not a
        religious ruling, and scholars differ on several of these choices. Ask
        someone you trust if you're unsure.
      </Text>

      <Panel aria-labelledby="zakat-choices">
        <PanelHeading title={<span id="zakat-choices">Your choices</span>} />
        <PanelBody>
          <Grid minItemWidth="15rem" gap="5">
            <fieldset className="zakat-count">
              <legend>What to count</legend>
              {ZAKAT_GROUPS.map((group) => {
                const about =
                  group === "stocks" && settings.shares === "long-term"
                    ? `${LONG_TERM_SHARE * 100}% of today's price`
                    : GROUPS[group].about;
                return (
                  <Checkbox
                    key={group}
                    label={GROUPS[group].label}
                    description={
                      z ? `${about}: ${groupValue(z.groups[group])}` : about
                    }
                    isSelected={settings.include[group]}
                    onChange={(on) =>
                      setSettings({
                        ...settings,
                        include: { ...settings.include, [group]: on },
                      })
                    }
                  />
                );
              })}
            </fieldset>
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
            {settings.include.stocks && (
              <RadioGroup
                label="How to count stocks and ETFs"
                hint="Shares you trade count in full. For shares you keep, some scholars count only the part of the company that is zakatable, often estimated at a quarter."
                value={settings.shares}
                onChange={(shares) =>
                  setSettings({
                    ...settings,
                    shares: shares as ZakatSettings["shares"],
                  })
                }
              >
                <Radio value="full" label="Their full value" />
                <Radio
                  value="long-term"
                  label={`${LONG_TERM_SHARE * 100}% of their value, for long-term shares`}
                />
              </RadioGroup>
            )}
          </Grid>
        </PanelBody>
      </Panel>

      {failed ? (
        <Alert tone="danger">{failed}</Alert>
      ) : list === null || invested === null ? (
        <Inline gap="3" align="center" role="status">
          <Spinner size="sm" decorative />
          <Text tone="muted">Loading your records…</Text>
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
                  label="Counted"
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
                    ? `What you've counted is above the nisab, so the estimate is 2.5% of ${formatMoney(z.total)}.`
                    : "What you've counted is below the nisab, so on this alone nothing is due."}
              </Text>
              {z.lines.length > 0 && (
                <ul className="plain-list" aria-label="Gold and silver counted">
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
              {unpricedPieces > 0 && (
                <Text variant="caption" tone="warning">
                  {unpricedPieces}{" "}
                  {unpricedPieces === 1 ? "piece isn't" : "pieces aren't"}{" "}
                  counted because there's no rate for its purity.{" "}
                  <Link href="#/rates">Add your own rate</Link>.
                </Text>
              )}
              {unpricedHoldings > 0 && (
                <Text variant="caption" tone="warning">
                  {unpricedHoldings}{" "}
                  {unpricedHoldings === 1
                    ? "investment isn't"
                    : "investments aren't"}{" "}
                  counted because there's no price yet.{" "}
                  <Link href="#/investments">Add today's price</Link>.
                </Text>
              )}
              {z.otherProperty > 0 && settings.include.property && (
                <Text variant="caption" tone="muted">
                  {z.otherProperty}{" "}
                  {z.otherProperty === 1 ? "property is" : "properties are"}{" "}
                  left out, because property you live in, keep or rent out isn't
                  itself counted. Rent you've saved is part of your cash.
                </Text>
              )}
              <Text variant="caption" tone="muted">
                Zakat is due once a full lunar year (hawl) has passed with your
                wealth at or above the nisab. Cash, savings and money owed to
                you count too, and debts can reduce it. {product.name} doesn't
                record those, so your full figure may differ. Stones and making
                charges are left out: jewellery counts for its metal only.
              </Text>
            </PanelBody>
          </Panel>
        )
      )}
    </div>
  );
}
