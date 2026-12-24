import { Plus } from "lucide-react";
import {
  Alert,
  EmptyState,
  Grid,
  Inline,
  Link,
  Panel,
  PanelBleed,
  PanelBody,
  PanelHeading,
  Spinner,
  Stat,
  Table,
  Text,
  VisuallyHidden,
  ButtonLink,
} from "@silsilalabs/ui";
import type { TableColumn } from "@silsilalabs/ui";
import {
  METAL_NAMES,
  formatGrams,
  formatMoney,
  portfolio,
  purityLabel,
} from "../metals.ts";
import { HOLDING_KINDS_PLURAL, holdingTotals } from "../holdings.ts";
import type { HoldingTotals } from "../holdings.ts";
import { hrefFor } from "../settings.ts";
import type { HoldingsState } from "../useHoldings.ts";
import type { PiecesState } from "../usePieces.ts";
import type { RatesState } from "../useRates.ts";
import type { Metal, Portfolio } from "../metals.ts";
import { Gain, Money, PageHeader } from "../ui.tsx";
import { RatesStrip } from "./RatesStrip.tsx";

export function PortfolioPage({
  pieces,
  rates,
  holdings,
}: {
  pieces: PiecesState;
  rates: RatesState;
  holdings: HoldingsState;
}) {
  const list = pieces.pieces;
  const invested = (holdings.holdings?.length ?? 0) > 0;
  const addInvestment = (
    <ButtonLink
      variant="secondary"
      leadingIcon={Plus}
      href={hrefFor({ name: "newInvestment" })}
    >
      Add an investment
    </ButtonLink>
  );
  return (
    <div className="page">
      <PageHeader
        title="Your portfolio"
        description="What you own, and what it is worth today against what you paid."
        actions={
          <>
            <ButtonLink
              variant="primary"
              leadingIcon={Plus}
              href="#/pieces/new"
            >
              Add a piece
            </ButtonLink>
            {addInvestment}
          </>
        }
      />
      {pieces.error && <Alert tone="danger">{pieces.error}</Alert>}
      {holdings.error && <Alert tone="danger">{holdings.error}</Alert>}
      {invested && list && (
        <Everything
          metals={rates.rates ? portfolio(list, rates.rates) : null}
          pieces={list.filter((piece) => piece.status === "owned").length}
          investments={holdingTotals(holdings.holdings!)}
        />
      )}
      {list === null ? (
        <Inline gap="3" align="center" role="status">
          <Spinner size="sm" decorative />
          <Text tone="muted">Loading your pieces…</Text>
        </Inline>
      ) : list.length === 0 ? (
        !invested && (
          <Panel aria-labelledby="empty-title">
            <PanelBody>
              <EmptyState
                title={<span id="empty-title">Add your first piece</span>}
                description="Enter a piece's metal, purity, weight and what you paid, and Zewar shows what it's worth at today's rate. It's saved in your account."
                action={
                  <ButtonLink
                    variant="primary"
                    leadingIcon={Plus}
                    href="#/pieces/new"
                  >
                    Add a piece
                  </ButtonLink>
                }
              />
            </PanelBody>
          </Panel>
        )
      ) : rates.rates ? (
        <Summary pieces={pieces} rates={rates} among={invested} />
      ) : (
        <Text tone="muted">
          Your pieces are saved. Values show once a metal price is known.
        </Text>
      )}
      <RatesStrip rates={rates} />
    </div>
  );
}

type KindRow = {
  id: string;
  label: string;
  href: string;
  count: number;
  value: number | null;
  cost: number;
};

/** Metals and investments added together, and a row for each kind. */
function Everything({
  metals,
  pieces,
  investments,
}: {
  metals: Portfolio | null;
  /** Pieces owned, known even while there are no metal prices. */
  pieces: number;
  investments: HoldingTotals;
}) {
  const value = (metals?.value ?? 0) + investments.value;
  const cost = (metals?.cost ?? 0) + investments.cost;
  const sales = (metals?.realized.gain ?? 0) + investments.realized;
  const left = (metals ? metals.unpriced : pieces) + investments.unpriced;
  const rows: KindRow[] = [
    ...(pieces > 0
      ? [
          {
            id: "metals",
            label: "Jewellery and metals",
            href: hrefFor({ name: "pieces" }),
            count: pieces,
            value:
              metals && metals.unpriced < metals.count ? metals.value : null,
            cost: metals?.cost ?? 0,
          },
        ]
      : []),
    ...investments.byKind.map((k) => ({
      id: k.kind,
      label: HOLDING_KINDS_PLURAL[k.kind],
      href: hrefFor({ name: "investments" }),
      count: k.count,
      value: k.unpriced < k.count ? k.value : null,
      cost: k.cost,
    })),
  ];
  return (
    <Panel aria-labelledby="everything-title">
      <PanelBody>
        <VisuallyHidden as="div">
          <h2 id="everything-title">Everything you own</h2>
        </VisuallyHidden>
        <Grid className="stats" minItemWidth="11rem" gap="4">
          <Stat
            hero
            label="Everything, worth today"
            value={<Money fils={value} size="lg" />}
            delta={
              <Gain
                fils={value - cost}
                ratio={cost > 0 ? (value - cost) / cost : null}
              />
            }
          />
          <Stat label="You paid" value={<Money fils={cost} size="lg" />} />
          {sales !== 0 && (
            <Stat
              label="From sales"
              value={<Gain fils={sales} ratio={null} />}
            />
          )}
          {investments.income > 0 && (
            <Stat
              label={investments.rents ? "Dividends and rent" : "Dividends"}
              value={<Money fils={investments.income} />}
            />
          )}
        </Grid>
        {left > 0 && (
          <Text variant="caption" tone="warning">
            {left}{" "}
            {left === 1 ? "thing you own isn't" : "things you own aren't"}{" "}
            counted here because there's no price yet.
          </Text>
        )}
      </PanelBody>
      {rows.length > 0 && (
        <PanelBleed>
          <Table
            ariaLabel="By kind"
            columns={KIND_COLUMNS}
            rows={rows}
            getRowId={(row) => row.id}
          />
        </PanelBleed>
      )}
    </Panel>
  );
}

const KIND_COLUMNS: TableColumn<KindRow>[] = [
  {
    id: "kind",
    header: "Kind",
    primary: true,
    cell: (row) => <Link href={row.href}>{row.label}</Link>,
  },
  { id: "count", header: "How many", align: "end", cell: (row) => row.count },
  {
    id: "paid",
    header: "Paid",
    align: "end",
    cell: (row) =>
      row.value === null ? "–" : <Money fils={row.cost} size="sm" />,
  },
  {
    id: "worth",
    header: "Worth",
    align: "end",
    cell: (row) =>
      row.value === null ? (
        <Text as="span" tone="muted">
          No price yet
        </Text>
      ) : (
        <Money fils={row.value} size="sm" />
      ),
  },
  {
    id: "gain",
    header: "Gain",
    align: "end",
    cell: (row) =>
      row.value === null ? (
        "–"
      ) : (
        <Gain
          fils={row.value - row.cost}
          ratio={row.cost > 0 ? (row.value - row.cost) / row.cost : null}
        />
      ),
  },
];

function Summary({
  pieces,
  rates,
  among,
}: {
  pieces: PiecesState;
  rates: RatesState;
  /** True when investments are totalled above, so this says it's the metals alone. */
  among: boolean;
}) {
  const p = portfolio(pieces.pieces ?? [], rates.rates!);
  const live = p.breakEven ? rates.rates!.spot[p.breakEven.metal] : undefined;
  return (
    <>
      <Panel aria-labelledby="worth-title">
        <PanelBody>
          <VisuallyHidden as="div">
            <h2 id="worth-title">{among ? "Your metals" : "Worth today"}</h2>
          </VisuallyHidden>
          <Grid className="stats" minItemWidth="11rem" gap="4">
            <Stat
              hero
              label={among ? "Metals, worth today" : "Worth today"}
              value={<Money fils={p.value} size="lg" />}
              delta={<Gain fils={p.gain} ratio={p.gainRatio} />}
            />
            <Stat label="You paid" value={<Money fils={p.cost} size="lg" />} />
            <Stat label="Pieces" value={p.count} />
          </Grid>
          {p.unpriced > 0 && (
            <Text variant="caption" tone="warning">
              {p.unpriced} {p.unpriced === 1 ? "piece isn't" : "pieces aren't"}{" "}
              counted here because there's no {p.missing.join(" or ")} rate yet.{" "}
              <Link href="#/rates">Add your own rate</Link> or refresh the live
              prices.
            </Text>
          )}
          {p.breakEven && live && p.unpriced === 0 && (
            <Text variant="caption" tone="muted">
              Your {METAL_NAMES[p.breakEven.metal].toLowerCase()} covers what
              you paid once the fine metal reaches{" "}
              {formatMoney(p.breakEven.filsPerFineGram)} a gram. Today it is{" "}
              {formatMoney(live)}.
            </Text>
          )}
          {p.makingCharges > 0 && (
            <Text variant="caption" tone="muted">
              {formatMoney(p.makingCharges)} of what you paid was making charges
              and premiums, which shops don't usually buy back.
            </Text>
          )}
        </PanelBody>
      </Panel>
      {p.byMetal.length > 0 && (
        <Panel aria-labelledby="metal-title">
          <PanelHeading
            title={<span id="metal-title">By metal</span>}
            actions={<Link href="#/pieces">All pieces</Link>}
          />
          <PanelBleed>
            <Table
              ariaLabel="By metal"
              columns={METAL_COLUMNS}
              rows={metalRows(p)}
              getRowId={(row) => row.id}
            />
          </PanelBleed>
        </Panel>
      )}
      {p.realized.count > 0 && (
        <Panel aria-labelledby="sold-title">
          <PanelHeading title={<span id="sold-title">Pieces sold</span>} />
          <PanelBody>
            <Text>
              {p.realized.count} {p.realized.count === 1 ? "piece" : "pieces"}{" "}
              sold for <Money fils={p.realized.proceeds} /> against{" "}
              <Money fils={p.realized.cost} /> paid:{" "}
              <Gain fils={p.realized.gain} ratio={null} />.
            </Text>
          </PanelBody>
        </Panel>
      )}
    </>
  );
}

type MetalRow = {
  id: string;
  /** A metal's total, or one purity within it. */
  group: boolean;
  label: string;
  count: number;
  weight: string;
  value: number | null;
};

function metalRows(p: ReturnType<typeof portfolio>): MetalRow[] {
  return p.byMetal.flatMap((m) => [
    {
      id: m.metal,
      group: true,
      label: METAL_NAMES[m.metal],
      count: m.count,
      weight: `${formatGrams(Math.round(m.fineGrams * 1000))} fine`,
      value: m.unpriced === m.count ? null : m.value,
    },
    ...p.byStandard
      .filter((k) => k.metal === (m.metal as Metal))
      .map((k) => ({
        id: `${k.metal}-${k.fineness}`,
        group: false,
        label: purityLabel(k.metal, k.fineness),
        count: k.count,
        weight: formatGrams(k.weightMg),
        value: k.value,
      })),
  ]);
}

const METAL_COLUMNS: TableColumn<MetalRow>[] = [
  {
    id: "purity",
    header: "Purity",
    primary: true,
    cell: (row) =>
      row.group ? (
        <Text as="span" weight="semibold">
          {row.label}
        </Text>
      ) : (
        <span className="purity-row">{row.label}</span>
      ),
  },
  { id: "count", header: "Pieces", align: "end", cell: (row) => row.count },
  { id: "weight", header: "Weight", align: "end", cell: (row) => row.weight },
  {
    id: "worth",
    header: "Worth",
    align: "end",
    cell: (row) =>
      row.value === null ? (
        <Text as="span" tone="muted">
          No rate yet
        </Text>
      ) : (
        <Money fils={row.value} size="sm" />
      ),
  },
];
