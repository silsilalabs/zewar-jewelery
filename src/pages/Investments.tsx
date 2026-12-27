import { Plus } from "lucide-react";
import { useState } from "react";
import {
  Alert,
  Button,
  ButtonLink,
  EmptyState,
  FilterBar,
  Inline,
  Link,
  SegmentedControl,
  Spinner,
  Text,
} from "@silsilalabs/ui";
import {
  HOLDING_KINDS,
  formatUnits,
  matchesHolding,
  valueHolding,
} from "../holdings.ts";
import { hrefFor } from "../settings.ts";
import type { HoldingsState } from "../useHoldings.ts";
import { canPrice } from "../stockPrices.ts";
import type { StockPricesState } from "../useStockPrices.ts";
import { Gain, Money, PageHeader, PieceCard } from "../ui.tsx";

type Show = "held" | "sold";

export function InvestmentsPage({
  holdings,
  prices,
}: {
  holdings: HoldingsState;
  prices: StockPricesState;
}) {
  const [query, setQuery] = useState("");
  const [show, setShow] = useState<Show>("held");
  const list = holdings.holdings;
  const add = (
    <Inline gap="2" wrap>
      <ButtonLink
        variant="secondary"
        href={hrefFor({ name: "manyInvestments" })}
      >
        Add many
      </ButtonLink>
      <ButtonLink
        variant="primary"
        leadingIcon={Plus}
        href={hrefFor({ name: "newInvestment" })}
      >
        Add an investment
      </ButtonLink>
    </Inline>
  );
  const valued = (list ?? []).map((holding) => ({
    holding,
    v: valueHolding(holding),
  }));
  // One with nothing recorded yet is shown with the ones held, so it isn't lost.
  const isSold = (v: (typeof valued)[number]["v"]) =>
    v.units === 0 && v.hasBought;
  const shown = valued
    .filter(
      ({ holding, v }) =>
        isSold(v) === (show === "sold") && matchesHolding(holding, query),
    )
    .sort(
      (a, b) =>
        (b.v.value ?? -1) - (a.v.value ?? -1) ||
        a.holding.name.localeCompare(b.holding.name),
    );

  return (
    <div className="page">
      <PageHeader
        title="Your investments"
        description="Stocks, ETFs and property, with what you paid and what they're worth."
        actions={list?.length ? add : undefined}
      />
      {holdings.error && <Alert tone="danger">{holdings.error}</Alert>}
      {prices.connected && prices.problem && (
        <Alert tone="warning">{prices.problem}</Alert>
      )}
      {list === null ? (
        !holdings.error && (
          <Inline gap="3" align="center" role="status">
            <Spinner size="sm" decorative />
            <Text tone="muted">Loading your investments…</Text>
          </Inline>
        )
      ) : list.length === 0 ? (
        <EmptyState
          headingLevel={2}
          title="Add your first investment"
          description="Record what you bought and what you paid, and see your profit as the price changes. Any market works, and property too."
          action={add}
        />
      ) : (
        <>
          <FilterBar
            searchValue={query}
            onSearchChange={setQuery}
            searchPlaceholder="Name, ticker, broker or market"
            quickFilters={
              <SegmentedControl
                aria-label="Show"
                value={show}
                onChange={setShow}
                options={[
                  { value: "held", label: "Held" },
                  { value: "sold", label: "Sold" },
                ]}
              />
            }
          />
          {shown.length === 0 ? (
            <EmptyState
              variant={query ? "no-results" : "default"}
              description={
                query
                  ? "No investments match that search."
                  : show === "sold"
                    ? "Investments you've sold completely show here."
                    : "You don't hold any investments now."
              }
            />
          ) : (
            <ul className="piece-list">
              {shown.map(({ holding, v }) => (
                <li key={holding.id}>
                  <a
                    className="piece-link"
                    href={hrefFor({ name: "investment", id: holding.id })}
                  >
                    <PieceCard className="holding-card">
                      <span className="piece-main">
                        <Text as="span" weight="semibold" truncate>
                          {holding.name}
                        </Text>
                        <Text as="span" variant="caption" tone="muted">
                          {[
                            holding.ticker,
                            HOLDING_KINDS[holding.kind],
                            v.units > 0 &&
                              holding.kind !== "property" &&
                              `${formatUnits(v.units)} units`,
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </Text>
                      </span>
                      <span className="piece-value">
                        {show === "sold" ? (
                          <Gain fils={v.profit ?? 0} ratio={v.profitRatio} />
                        ) : !v.hasBought ? (
                          <Text as="span" variant="caption" tone="muted">
                            Nothing bought yet
                          </Text>
                        ) : v.value === null ? (
                          <Text as="span" variant="caption" tone="muted">
                            No price yet
                          </Text>
                        ) : (
                          <>
                            <Money fils={v.value} />
                            <Gain fils={v.gain ?? 0} ratio={v.gainRatio} />
                          </>
                        )}
                      </span>
                    </PieceCard>
                  </a>
                </li>
              ))}
            </ul>
          )}
          {show === "held" && list.some(canPrice) && (
            <Inline gap="3" align="center" wrap>
              {prices.connected ? (
                <>
                  <Text variant="caption" tone="muted">
                    US prices come from Twelve Data, at most every 15 minutes.
                  </Text>
                  <Button
                    variant="secondary"
                    size="sm"
                    loading={prices.loading}
                    onClick={prices.refresh}
                  >
                    Update US prices
                  </Button>
                </>
              ) : (
                prices.connected === false && (
                  <Text variant="caption" tone="muted">
                    Your US prices can update on their own.{" "}
                    <Link href={hrefFor({ name: "settings" })}>
                      Set it up in Settings
                    </Link>
                    .
                  </Text>
                )
              )}
            </Inline>
          )}
        </>
      )}
    </div>
  );
}
