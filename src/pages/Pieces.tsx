import { Plus } from "lucide-react";
import { memo, useMemo, useState } from "react";
import {
  Alert,
  EmptyState,
  FilterBar,
  FilterChip,
  Inline,
  SegmentedControl,
  SortMenu,
  Spinner,
  Text,
  ButtonLink,
} from "@silsilalabs/ui";
import { formatGrams, isBullion, standardName, valuePiece } from "../metals.ts";
import type { Piece, Rates, Status } from "../metals.ts";
import type { PieceStore } from "../store.ts";
import { matchesQuery, PIECE_TYPES, STATUSES } from "../pieces.ts";
import type { Kind, PieceSort } from "../pieces.ts";
import { hrefFor } from "../settings.ts";
import type { PiecesState } from "../usePieces.ts";
import type { RatesState } from "../useRates.ts";
import { Gain, Money, PageHeader, PieceCard, PieceThumb } from "../ui.tsx";

const KINDS: Record<Kind, string> = {
  all: "Everything",
  jewellery: "Jewellery",
  bullion: "Coins and bars",
};

const SORTS: Record<PieceSort, string> = {
  newest: "Newest first",
  value: "Worth most",
  gain: "Biggest gain",
  weight: "Heaviest",
  name: "Name",
};

export function PiecesPage({
  pieces,
  rates,
}: {
  pieces: PiecesState;
  rates: RatesState;
}) {
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<Kind>("all");
  const [status, setStatus] = useState<Status>("owned");
  const [sort, setSort] = useState<PieceSort>("newest");
  const shown = useMemo(() => {
    const list = (pieces.pieces ?? []).filter(
      (p) =>
        p.status === status &&
        (kind === "all" || (kind === "bullion") === isBullion(p)) &&
        matchesQuery(p, query),
    );
    const r = rates.rates;
    const key = (p: Piece): number | string => {
      if (sort === "name") return p.name.toLowerCase();
      if (sort === "weight") return -p.weightMg;
      if (sort === "newest")
        return -(Date.parse(p.purchaseDate ?? p.created) || 0);
      if (!r) return 0;
      const v = valuePiece(p, r);
      if (!v) return Infinity;
      return sort === "value" ? -v.value : -v.gain;
    };
    return list.sort((a, b) => {
      const ka = key(a);
      const kb = key(b);
      return ka < kb ? -1 : ka > kb ? 1 : 0;
    });
  }, [pieces.pieces, rates.rates, query, status, kind, sort]);

  return (
    <div className="page">
      <PageHeader
        title="Your pieces"
        description="Every piece you've added, with its value today."
        actions={
          <>
            <ButtonLink
              variant="secondary"
              href={hrefFor({ name: "manyPieces" })}
            >
              Add many
            </ButtonLink>
            <ButtonLink
              variant="primary"
              leadingIcon={Plus}
              href="#/pieces/new"
            >
              Add a piece
            </ButtonLink>
          </>
        }
      />
      {pieces.error && <Alert tone="danger">{pieces.error}</Alert>}
      <FilterBar
        searchValue={query}
        onSearchChange={setQuery}
        searchPlaceholder="Name, shop, metal, karat or tag"
        quickFilters={
          <SegmentedControl
            aria-label="Status"
            value={status}
            onChange={(next) => setStatus(next as Status)}
            options={(Object.keys(STATUSES) as Status[]).map((s) => ({
              value: s,
              label: STATUSES[s],
            }))}
          />
        }
        moreFilters={(Object.keys(KINDS) as Kind[]).map((k) => (
          <FilterChip
            key={k}
            label={KINDS[k]}
            selected={kind === k}
            onToggle={() => setKind(k)}
          />
        ))}
        // On a phone the kinds sit behind this button, so it says which one is on.
        moreFiltersTitle={kind === "all" ? "Kind" : `Kind: ${KINDS[kind]}`}
        sort={
          <SortMenu
            value={sort}
            onChange={setSort}
            options={(Object.keys(SORTS) as PieceSort[]).map((s) => ({
              value: s,
              label: SORTS[s],
            }))}
          />
        }
      />
      {pieces.pieces === null ? (
        !pieces.error && (
          <Inline gap="3" align="center" role="status">
            <Spinner size="sm" decorative />
            <Text tone="muted">Loading your pieces…</Text>
          </Inline>
        )
      ) : shown.length === 0 ? (
        <EmptyState
          variant={query ? "no-results" : "default"}
          description={
            query
              ? "No pieces match that search."
              : kind === "bullion"
                ? `No ${STATUSES[status].toLowerCase()} coins or bars.`
                : kind === "jewellery"
                  ? `No ${STATUSES[status].toLowerCase()} jewellery.`
                  : `No ${STATUSES[status].toLowerCase()} pieces.`
          }
        />
      ) : (
        <ul className="piece-list">
          {shown.map((piece) => (
            <li key={piece.id}>
              <PieceRow
                piece={piece}
                rates={rates.rates}
                store={pieces.store}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** One piece in the list. Drawn again only when it or the prices change, not on each key typed. */
const PieceRow = memo(function PieceRow({
  piece,
  rates,
  store,
}: {
  piece: Piece;
  rates: Rates | null;
  store: PieceStore;
}) {
  const v = rates ? valuePiece(piece, rates) : null;
  return (
    <a className="piece-link" href={`#/pieces/${piece.id}`}>
      <PieceCard>
        <PieceThumb store={store} piece={piece} />
        <span className="piece-main">
          <Text as="span" weight="semibold" truncate>
            {piece.name}
          </Text>
          <Text as="span" variant="caption" tone="muted">
            {PIECE_TYPES[piece.type]} ·{" "}
            {standardName(piece.metal, piece.fineness)} ·{" "}
            {formatGrams(piece.weightMg)}
          </Text>
        </span>
        {v && piece.status === "owned" && (
          <span className="piece-value">
            <Money fils={v.value} />
            <Gain fils={v.gain} ratio={v.gainRatio} />
          </span>
        )}
        {!v && rates && piece.status === "owned" && (
          <Text
            as="span"
            variant="caption"
            tone="muted"
            className="piece-value"
          >
            No {standardName(piece.metal, piece.fineness)} rate yet
          </Text>
        )}
      </PieceCard>
    </a>
  );
});
