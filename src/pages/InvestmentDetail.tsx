import { useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import {
  Alert,
  Button,
  ButtonLink,
  ConfirmDialog,
  EmptyState,
  Grid,
  IconButton,
  Inline,
  Link,
  Panel,
  PanelBleed,
  PanelBody,
  PanelFooter,
  PanelHeading,
  Spinner,
  Stat,
  Table,
  Text,
  VisuallyHidden,
} from "@silsilalabs/ui";
import type { TableColumn } from "@silsilalabs/ui";
import {
  HOLDING_KINDS,
  MARKETS,
  PROPERTY_USES,
  entriesProblem,
  entryFils,
  entryName,
  formatPrice,
  formatUnits,
  inOrder,
  valueHolding,
} from "../holdings.ts";
import type { Entry, Holding } from "../holdings.ts";
import { hrefFor } from "../settings.ts";
import type { HoldingsState } from "../useHoldings.ts";
import { Gain, Money, PageHeader, timeAgo } from "../ui.tsx";
import { EntryDialog, PriceDialog } from "./InvestmentDialogs.tsx";

const day = (date: string) =>
  new Date(`${date}T00:00:00`).toLocaleDateString("en-AE", {
    dateStyle: "medium",
  });

type Open =
  | { what: "entry"; entry: Entry | null }
  | { what: "price" }
  | { what: "delete" }
  | { what: "deleteEntry"; entry: Entry }
  | null;

export function InvestmentDetail({
  id,
  holdings,
}: {
  id: string;
  holdings: HoldingsState;
}) {
  const [open, setOpen] = useState<Open>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const holding = holdings.holdings?.find((h) => h.id === id);
  if (!holding) {
    const loading = holdings.holdings === null && !holdings.error;
    return (
      <div className="page">
        {loading ? (
          <Inline gap="3" align="center" role="status">
            <Spinner size="sm" decorative />
            <Text tone="muted">Loading…</Text>
          </Inline>
        ) : (
          <PageHeader
            title="Investment not found"
            description={
              <>
                {holdings.error ?? "It may have been deleted."}{" "}
                <Link href={hrefFor({ name: "investments" })}>
                  Back to your investments
                </Link>
              </>
            }
          />
        )}
      </div>
    );
  }
  const property = holding.kind === "property";
  const close = () => setOpen(null);

  function askToDelete(entry: Entry) {
    // Taking a purchase away can leave a later sale with nothing to sell.
    const left = holding!.entries.filter((e) => e.id !== entry.id);
    if (entriesProblem(left))
      setProblem(
        `That purchase can't be deleted, because ${
          property ? "it" : "units from it"
        } ${property ? "was" : "were"} sold later. Delete the sale first.`,
      );
    else {
      setProblem(null);
      setOpen({ what: "deleteEntry", entry });
    }
  }

  /** The dialog stays open until told to close, so a failure has to close it too. */
  async function remove(work: () => Promise<void>) {
    try {
      await work();
      return true;
    } catch {
      setProblem("That couldn't be deleted. Try again.");
      return false;
    } finally {
      close();
    }
  }

  return (
    <div className="page">
      <PageHeader
        back={{ href: hrefFor({ name: "investments" }), label: "Investments" }}
        title={holding.name}
        description={[
          holding.ticker,
          HOLDING_KINDS[holding.kind],
          property
            ? PROPERTY_USES[holding.use ?? "home"]
            : MARKETS[holding.market],
        ]
          .filter(Boolean)
          .join(" · ")}
        actions={
          <ButtonLink
            variant="secondary"
            leadingIcon={Pencil}
            href={hrefFor({ name: "editInvestment", id })}
          >
            Edit
          </ButtonLink>
        }
      />
      {holding.entries.some((e) => e.type === "buy") && (
        <Value holding={holding} onPrice={() => setOpen({ what: "price" })} />
      )}
      {problem && <Alert tone="warning">{problem}</Alert>}
      <Panel aria-labelledby="entries-title">
        <PanelHeading
          title={<span id="entries-title">Bought, sold and paid out</span>}
          actions={
            holding.entries.length > 0 && (
              <Button
                variant="secondary"
                size="sm"
                leadingIcon={Plus}
                onClick={() => setOpen({ what: "entry", entry: null })}
              >
                Add a record
              </Button>
            )
          }
        />
        {holding.entries.length === 0 ? (
          <PanelBody>
            <EmptyState
              title="Add what you bought"
              description={
                property
                  ? "Enter the date and the price you paid. Then add any costs since, such as a renovation, and any rent."
                  : "Enter the date, how many units and the price you paid. Add each purchase on its own, then any sales and dividends."
              }
              action={
                <Button
                  variant="primary"
                  leadingIcon={Plus}
                  onClick={() => setOpen({ what: "entry", entry: null })}
                >
                  Add a record
                </Button>
              }
            />
          </PanelBody>
        ) : (
          <PanelBleed>
            <Table
              ariaLabel="Bought, sold and paid out"
              columns={entryColumns(holding)}
              rows={inOrder(holding.entries).reverse()}
              getRowId={(entry) => entry.id}
              rowActions={(entry) => {
                const what = `${entryName(holding.kind, entry.type).toLowerCase()} on ${day(entry.date)}`;
                return (
                  <Inline gap="1">
                    <IconButton
                      icon={Pencil}
                      label={`Edit: ${what}`}
                      variant="ghost"
                      size="sm"
                      onClick={() => setOpen({ what: "entry", entry })}
                    />
                    <IconButton
                      icon={Trash2}
                      label={`Delete: ${what}`}
                      variant="ghost"
                      size="sm"
                      onClick={() => askToDelete(entry)}
                    />
                  </Inline>
                );
              }}
            />
          </PanelBleed>
        )}
      </Panel>
      <Panel aria-labelledby="facts-title">
        <PanelHeading title={<span id="facts-title">Details</span>} />
        <PanelBody>
          <dl className="facts">
            <dt>Currency</dt>
            <dd>{holding.currency}</dd>
            {holding.broker && (
              <>
                <dt>Broker</dt>
                <dd>{holding.broker}</dd>
              </>
            )}
            {!holding.includeInSifr && (
              <>
                <dt>Sifr</dt>
                <dd>Not counted in Sifr's Net Worth</dd>
              </>
            )}
          </dl>
          {holding.notes && <Text className="notes">{holding.notes}</Text>}
        </PanelBody>
        <PanelFooter>
          <Button variant="text" onClick={() => setOpen({ what: "delete" })}>
            Delete investment
          </Button>
        </PanelFooter>
      </Panel>

      {open?.what === "entry" && (
        <EntryDialog
          holding={holding}
          entry={open.entry}
          onSave={(entry) => holdings.saveEntry(id, entry)}
          onClose={close}
        />
      )}
      {open?.what === "price" && (
        <PriceDialog holding={holding} onSave={holdings.save} onClose={close} />
      )}
      <ConfirmDialog
        open={open?.what === "deleteEntry"}
        onOpenChange={(next) => !next && close()}
        tone="danger"
        title="Delete this record?"
        description="Your cost and profit are worked out again without it. This can't be undone."
        confirmLabel="Delete"
        cancelLabel="Keep it"
        onConfirm={async () => {
          if (open?.what === "deleteEntry")
            await remove(() => holdings.removeEntry(id, open.entry.id));
        }}
      />
      <ConfirmDialog
        open={open?.what === "delete"}
        onOpenChange={(next) => !next && close()}
        tone="danger"
        title="Delete this investment?"
        description="Everything recorded for it is deleted too, including past sales and money it paid out. If you sold it, record the sale instead. This can't be undone."
        confirmLabel="Delete"
        cancelLabel="Keep it"
        onConfirm={async () => {
          if (await remove(() => holdings.remove(id)))
            location.hash = hrefFor({ name: "investments" });
        }}
      />
    </div>
  );
}

function Value({
  holding,
  onPrice,
}: {
  holding: Holding;
  onPrice: () => void;
}) {
  const v = valueHolding(holding);
  const held = v.units > 0;
  const property = holding.kind === "property";
  return (
    <Panel aria-labelledby="value-title">
      <PanelBody>
        <VisuallyHidden as="div">
          <h2 id="value-title">Value and profit</h2>
        </VisuallyHidden>
        <Grid className="stats" minItemWidth="11rem" gap="4">
          {held ? (
            <Stat
              hero
              label="Worth today"
              value={
                v.value === null ? (
                  "No price yet"
                ) : (
                  <Money fils={v.value} size="lg" />
                )
              }
              delta={
                v.gain !== null && <Gain fils={v.gain} ratio={v.gainRatio} />
              }
            />
          ) : (
            <Stat
              hero
              label="Total profit, all sold"
              value={<Gain fils={v.profit ?? 0} ratio={v.profitRatio} />}
            />
          )}
          {held && (
            <>
              <Stat
                label="You paid"
                value={<Money fils={v.cost} size="lg" />}
              />
              {!property && <Stat label="Units" value={formatUnits(v.units)} />}
            </>
          )}
          {v.hasSold && (
            <Stat
              label="From sales"
              value={<Gain fils={v.realized} ratio={null} />}
            />
          )}
          {v.income > 0 && (
            <Stat
              label={property ? "Rent" : "Dividends"}
              value={<Money fils={v.income} />}
            />
          )}
          {held && v.profit !== null && (v.hasSold || v.income > 0) && (
            <Stat
              label="Total profit"
              value={<Gain fils={v.profit} ratio={v.profitRatio} />}
            />
          )}
        </Grid>
        {held && (
          <Inline gap="3" align="center" wrap>
            <Text variant="caption" tone="muted">
              {holding.price === null || !holding.priceAt
                ? property
                  ? "Add your own estimate of what it would sell for today."
                  : "Add today's price to see what it's worth."
                : property
                  ? `Your estimate of ${formatPrice(holding.price, holding.currency)}, entered ${timeAgo(holding.priceAt)}.`
                  : `${formatPrice(holding.price, holding.currency)} a unit, ${
                      holding.priceSource === "twelvedata"
                        ? "from Twelve Data"
                        : "entered"
                    } ${timeAgo(holding.priceAt)}.`}
            </Text>
            <Button variant="secondary" size="sm" onClick={onPrice}>
              {`${holding.price === null ? "Add" : "Update"} the ${property ? "value" : "price"}`}
            </Button>
          </Inline>
        )}
      </PanelBody>
    </Panel>
  );
}

function entryColumns({ kind, currency }: Holding): TableColumn<Entry>[] {
  const property = kind === "property";
  return [
    {
      id: "what",
      header: "Record",
      primary: true,
      cell: (e) => (
        <Text as="span" weight="semibold">
          {entryName(kind, e.type)}
        </Text>
      ),
    },
    { id: "date", header: "Date", cell: (e) => day(e.date) },
    ...(property
      ? []
      : [
          {
            id: "units",
            header: "Units",
            align: "end" as const,
            cell: (e: Entry) => (e.units === null ? "–" : formatUnits(e.units)),
          },
        ]),
    {
      id: "price",
      header: property ? "Amount" : "Price",
      align: "end",
      cell: (e) => {
        const shown = e.price ?? (property ? e.amount : null);
        return shown === null ? "–" : formatPrice(shown, currency);
      },
    },
    {
      id: "fee",
      header: property ? "Fees or costs" : "Fees or tax",
      align: "end",
      cell: (e) => (e.fee ? formatPrice(e.fee, currency) : "–"),
    },
    {
      id: "total",
      header: "Total",
      align: "end",
      cell: (e) => <Money fils={entryFils(e)} size="sm" />,
    },
  ];
}
