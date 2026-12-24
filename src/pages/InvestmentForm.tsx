import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import {
  Alert,
  Button,
  ButtonLink,
  Checkbox,
  Form,
  Grid,
  Inline,
  Link,
  Panel,
  PanelBody,
  Select,
  Spinner,
  Text,
  TextArea,
  TextField,
} from "@silsilalabs/ui";
import {
  HOLDING_KINDS,
  MARKETS,
  PRICE_PLACES,
  PROPERTY_USES,
  blankHolding,
  decimalText,
  fixedRate,
  marketCurrency,
  parseDecimal,
} from "../holdings.ts";
import type { Holding, HoldingKind, Market, PropertyUse } from "../holdings.ts";
import { hrefFor } from "../settings.ts";
import type { Stock } from "../stocks/search.ts";
import type { HoldingsState } from "../useHoldings.ts";
import type { StockPricesState } from "../useStockPrices.ts";
import { PageHeader } from "../ui.tsx";
import { StockFinder } from "./StockFinder.tsx";
import {
  DecimalField,
  PRICE_ERROR,
  RATE_ERROR,
  RateField,
  focusProblem,
  readRate,
} from "./holdingFields.tsx";

const choices = <T extends string>(options: Record<T, string>) =>
  (Object.keys(options) as T[]).map((value) => ({
    value,
    label: options[value],
  }));

/** Why a picked stock's price didn't fill in. */
const NO_PRICE = {
  key: "Twelve Data no longer accepts your key. Add it again in Settings.",
  limit:
    "Your free Twelve Data plan has reached its limit for now. Enter the price yourself.",
  down: "The price couldn't be fetched just now. Enter it yourself.",
  missing: "Twelve Data has no price for this one. Enter it yourself.",
};

type NowPrice = {
  text: string;
  /** When Twelve Data gave it, or null once it's typed. */
  at: string | null;
  note?: string;
  loading?: boolean;
};
const NO_NOW_PRICE: NowPrice = { text: "", at: null };

export function InvestmentForm({
  id,
  holdings,
  prices,
}: {
  id: string | null;
  holdings: HoldingsState;
  prices: StockPricesState;
}) {
  const existing = holdings.holdings?.find((h) => h.id === id);
  const [draft, setDraft] = useState<Holding | null>(() =>
    id ? null : blankHolding(new Date()),
  );
  const [rate, setRate] = useState("");
  // Today's price, asked for only when adding. Later it's changed on the investment's page.
  const [now, setNow] = useState(NO_NOW_PRICE);
  const asked = useRef(0);
  const picked = useRef(false);
  const nameBox = useRef<HTMLInputElement>(null);
  const [problems, setProblems] = useState<
    Partial<Record<"name" | "currency" | "rate" | "price", string>>
  >({});
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (existing && !draft) {
      setDraft(existing);
      if (fixedRate(existing.currency) === null)
        setRate(decimalText(existing.rate, PRICE_PLACES));
    }
  }, [existing, draft]);

  if (!draft) {
    return (
      <div className="page">
        {holdings.holdings === null && !holdings.error ? (
          <Inline gap="3" align="center" role="status">
            <Spinner size="sm" decorative />
            <Text tone="muted">Loading…</Text>
          </Inline>
        ) : (
          <Text role="status">
            {holdings.error ?? "That investment wasn't found."}
          </Text>
        )}
      </div>
    );
  }

  const change = (next: Partial<Holding>) => setDraft({ ...draft, ...next });
  // Amounts already recorded are in this currency, so it can't change under them.
  const locked = draft.entries.length > 0 || draft.price !== null;
  const property = draft.kind === "property";
  const isUs = !property && draft.market === "us";

  /** Drops a price that belonged to another stock, and any still on its way. */
  function forgetPrice() {
    asked.current += 1;
    setNow(NO_NOW_PRICE);
  }

  async function pick(stock: Stock) {
    const { ticker, name, kind, market, currency } = stock;
    picked.current = true;
    change({ ticker, name, kind, market, currency });
    if (currency !== draft!.currency) setRate("");
    setProblems({});
    forgetPrice();
    if (market !== "us" || !prices.connected) return;
    const mine = asked.current;
    setNow({ ...NO_NOW_PRICE, loading: true });
    const quote = await prices.quote(ticker);
    // Another was picked, or a price typed, while this was on its way.
    if (mine !== asked.current) return;
    setNow(
      "problem" in quote
        ? { ...NO_NOW_PRICE, note: NO_PRICE[quote.problem] }
        : { text: decimalText(quote.price, PRICE_PLACES), at: quote.at },
    );
  }

  /** Starts one that isn't in the list, without the details of one picked before it. */
  function addOwn(name: string) {
    if (!picked.current) return change({ name });
    picked.current = false;
    const { kind, ticker, market, currency } = blankHolding(new Date());
    change({ name, kind, ticker, market, currency });
    setRate("");
    forgetPrice();
  }

  function changeKind(kind: HoldingKind) {
    if ((kind === "property") === property) return change({ kind });
    forgetPrice();
    change(
      kind === "property"
        ? {
            kind,
            use: "home",
            market: "other",
            currency: "AED",
            ticker: "",
            broker: "",
          }
        : { kind, use: null, market: "us", currency: "USD" },
    );
  }
  const back = id
    ? { href: hrefFor({ name: "investment", id }), label: draft.name }
    : { href: hrefFor({ name: "investments" }), label: "Investments" };

  async function submit(event: FormEvent) {
    event.preventDefault();
    const currency = draft!.currency.trim().toUpperCase();
    const found: typeof problems = {};
    if (!draft!.name.trim()) found.name = "Give the investment a name.";
    const knownRate = readRate(currency, rate);
    if (!/^[A-Z]{3}$/.test(currency))
      found.currency = "Enter the currency's three letters, like GBP.";
    else if (knownRate === null) found.rate = RATE_ERROR;
    const asksPrice = !id && !property && now.text.trim() !== "";
    const price = asksPrice ? parseDecimal(now.text, PRICE_PLACES) : null;
    if (asksPrice && price === null) found.price = PRICE_ERROR;
    setProblems(found);
    if (Object.keys(found).length) return focusProblem();
    const ticker = draft!.ticker.trim().toUpperCase();
    // An automatic price belongs to the ticker it was found for.
    const outdated =
      existing?.priceSource === "twelvedata" && existing.ticker !== ticker;
    setSaving(true);
    setFailed(false);
    try {
      await holdings.save({
        ...draft!,
        ...(outdated
          ? { price: null, priceAt: null, priceSource: "typed" as const }
          : {}),
        ...(price !== null
          ? {
              price,
              priceAt: now.at ?? new Date().toISOString(),
              priceSource: now.at
                ? ("twelvedata" as const)
                : ("typed" as const),
            }
          : {}),
        name: draft!.name.trim(),
        ticker,
        broker: draft!.broker.trim(),
        notes: draft!.notes.trim(),
        currency,
        rate: knownRate!,
      });
    } catch {
      setSaving(false);
      setFailed(true);
      return;
    }
    location.hash = hrefFor({ name: "investment", id: draft!.id });
  }

  return (
    <div className="page">
      <PageHeader
        back={back}
        title={id ? "Edit investment" : "Add an investment"}
        description={
          id ? undefined : "Next you'll add what you bought and what you paid."
        }
      />
      {!id && !property && (
        <StockFinder
          onPick={(stock) => void pick(stock)}
          onOwn={(name) => {
            addOwn(name);
            nameBox.current?.focus();
          }}
        />
      )}
      <Form className="piece-form" onSubmit={submit}>
        <Panel>
          <PanelBody>
            <Grid minItemWidth="15rem" gap="4">
              <TextField
                ref={nameBox}
                label="Name"
                hint={
                  property
                    ? "Something you'll recognise, like Marina flat."
                    : "The company or fund."
                }
                autoComplete="off"
                maxLength={120}
                value={draft.name}
                onChange={(e) => change({ name: e.target.value })}
                error={problems.name}
              />
              <Select
                label="Kind"
                value={draft.kind}
                disabled={locked && property}
                onChange={(kind) => changeKind(kind as HoldingKind)}
                // Shares can't become a property once there are records.
                options={choices(HOLDING_KINDS).filter(
                  ({ value }) => !locked || property || value !== "property",
                )}
              />
              {property && (
                <Select
                  label="What it's for"
                  hint="Zakat counts only property you mean to sell on."
                  value={draft.use ?? "home"}
                  onChange={(use) => change({ use: use as PropertyUse })}
                  options={choices(PROPERTY_USES)}
                />
              )}
              {!property && (
                <>
                  <TextField
                    label="Ticker"
                    hint="Its short code on the market, like AAPL."
                    optional
                    autoComplete="off"
                    maxLength={20}
                    value={draft.ticker}
                    onChange={(e) => {
                      change({ ticker: e.target.value });
                      // A fetched price was for the ticker before.
                      if (now.at || now.loading) forgetPrice();
                    }}
                  />
                  <Select
                    label="Market"
                    value={draft.market}
                    disabled={locked}
                    hint={
                      locked
                        ? "Fixed once you've recorded something, because your amounts are in its currency."
                        : undefined
                    }
                    onChange={(value) => {
                      const market = value as Market;
                      forgetPrice();
                      change({
                        market,
                        currency: marketCurrency(market) ?? "",
                      });
                    }}
                    options={choices(MARKETS)}
                  />
                </>
              )}
              {draft.market === "other" && (
                <TextField
                  label="Currency"
                  hint={
                    locked
                      ? "Fixed once you've recorded something."
                      : "Three letters, like GBP, EUR or SAR."
                  }
                  autoComplete="off"
                  maxLength={3}
                  disabled={locked}
                  value={draft.currency}
                  onChange={(e) =>
                    change({ currency: e.target.value.toUpperCase() })
                  }
                  error={problems.currency}
                />
              )}
              <RateField
                currency={draft.currency}
                value={rate}
                onChange={setRate}
                error={problems.rate}
                when="today"
              />
              {!id && !property && (
                <DecimalField
                  label={`Price of one unit now${
                    draft.currency ? ` (${draft.currency})` : ""
                  }`}
                  hint={
                    now.loading
                      ? "Getting the latest price…"
                      : now.at
                        ? "The latest price, from Twelve Data."
                        : (now.note ??
                          (isUs && prices.connected === false ? (
                            <>
                              US prices can fill in on their own.{" "}
                              <Link href={hrefFor({ name: "settings" })}>
                                Add a free key in Settings
                              </Link>
                              .
                            </>
                          ) : (
                            "You can add or change it later."
                          )))
                  }
                  optional
                  value={now.text}
                  onChange={(text) => {
                    asked.current += 1;
                    setNow({ text, at: null });
                  }}
                  error={problems.price}
                />
              )}
              {!property && (
                <TextField
                  label="Broker"
                  hint="Where you hold it."
                  optional
                  autoComplete="off"
                  maxLength={120}
                  value={draft.broker}
                  onChange={(e) => change({ broker: e.target.value })}
                />
              )}
            </Grid>
            <TextArea
              label="Notes"
              rows={3}
              maxLength={4000}
              value={draft.notes}
              onChange={(e) => change({ notes: e.target.value })}
            />
            <Checkbox
              label="Count in Sifr's Net Worth"
              description={`When Sifr is connected and you share ${property ? "property" : "stocks and ETFs"}, it lists this by name. Turn off to keep it in this portfolio only.`}
              isSelected={draft.includeInSifr}
              onChange={(on) => change({ includeInSifr: on })}
            />
          </PanelBody>
        </Panel>
        {failed && (
          <Alert tone="danger">
            This investment couldn't be saved. Try again.
          </Alert>
        )}
        <Inline gap="3" align="center" className="form-actions">
          <Button type="submit" variant="primary" loading={saving}>
            {saving ? "Saving…" : id ? "Save changes" : "Add investment"}
          </Button>
          <ButtonLink variant="ghost" href={back.href}>
            Cancel
          </ButtonLink>
        </Inline>
      </Form>
    </div>
  );
}
