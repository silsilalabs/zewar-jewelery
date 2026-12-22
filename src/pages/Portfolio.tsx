import { Plus } from "lucide-react";
import {
  Alert,
  Button,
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
import type { PiecesState } from "../usePieces.ts";
import type { RatesState } from "../useRates.ts";
import type { Metal } from "../metals.ts";
import { Gain, Money, PageHeader } from "../ui.tsx";
import { RatesStrip } from "./RatesStrip.tsx";

export function PortfolioPage({
  pieces,
  rates,
}: {
  pieces: PiecesState;
  rates: RatesState;
}) {
  const list = pieces.pieces;
  return (
    <div className="page">
      <PageHeader
        title="Your metals"
        description="What your collection is worth today against what you paid."
        actions={
          <ButtonLink variant="primary" leadingIcon={Plus} href="#/pieces/new">
            Add a piece
          </ButtonLink>
        }
      />
      {pieces.error && <Alert tone="danger">{pieces.error}</Alert>}
      {list === null ? (
        <Inline gap="3" align="center" role="status">
          <Spinner size="sm" decorative />
          <Text tone="muted">Loading your pieces…</Text>
        </Inline>
      ) : list.length === 0 ? (
        <Panel aria-labelledby="empty-title">
          <PanelBody>
            <EmptyState
              title={<span id="empty-title">Add your first piece</span>}
              description="Enter a piece's metal, purity, weight and what you paid, and Zewar shows what it's worth at today's rate. It's saved in your account."
              action={
                <Button
                  variant="primary"
                  leadingIcon={Plus}
                  onClick={() => {
                    location.hash = "#/pieces/new";
                  }}
                >
                  Add a piece
                </Button>
              }
            />
          </PanelBody>
        </Panel>
      ) : rates.rates ? (
        <Summary pieces={pieces} rates={rates} />
      ) : (
        <Text tone="muted">
          Your pieces are saved. Values show once a metal price is known.
        </Text>
      )}
      <RatesStrip rates={rates} />
    </div>
  );
}

function Summary({
  pieces,
  rates,
}: {
  pieces: PiecesState;
  rates: RatesState;
}) {
  const p = portfolio(pieces.pieces ?? [], rates.rates!);
  const live = p.breakEven ? rates.rates!.spot[p.breakEven.metal] : undefined;
  return (
    <>
      <Panel aria-labelledby="worth-title">
        <PanelBody>
          <VisuallyHidden as="div">
            <h2 id="worth-title">Worth today</h2>
          </VisuallyHidden>
          <Grid className="stats" minItemWidth="11rem" gap="4">
            <Stat
              hero
              label="Worth today"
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
          <PanelHeading title={<span id="sold-title">Sold</span>} />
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
