import { Plus } from "lucide-react";
import { useMemo, useState } from "react";
import {
  EmptyState,
  Inline,
  SegmentedControl,
  Spinner,
  Text,
} from "@silsilalabs/ui";
import { formatGrams, isBullion, standardName, valuePiece } from "../metals.ts";
import type { Piece, Status } from "../metals.ts";
import { matchesQuery, PIECE_TYPES, STATUSES } from "../pieces.ts";
import type { Kind, PieceSort } from "../pieces.ts";
import type { PiecesState } from "../usePieces.ts";
import type { RatesState } from "../useRates.ts";
import { Gain, Money, Photo, PieceCard } from "../ui.tsx";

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
      <div className="page-heading">
        <div>
          <h1 id="page-title" tabIndex={-1}>
            Your pieces
          </h1>
          <p>Every piece you've added, with its value today.</p>
        </div>
        <a className="primary" href="#/pieces/new">
          <Plus size={18} aria-hidden />
          Add a piece
        </a>
      </div>
      <div className="toolbar">
        <label className="field">
          <span>Search</span>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Name, shop, metal, karat or tag"
          />
        </label>
        <SegmentedControl
          aria-label="Show"
          value={status}
          onChange={(next) => setStatus(next as Status)}
          options={(Object.keys(STATUSES) as Status[]).map((s) => ({
            value: s,
            label: STATUSES[s],
          }))}
        />
        <label className="field">
          <span>Kind</span>
          <select
            value={kind}
            onChange={(e) => setKind(e.target.value as Kind)}
          >
            {(Object.keys(KINDS) as Kind[]).map((k) => (
              <option key={k} value={k}>
                {KINDS[k]}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Sort</span>
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as PieceSort)}
          >
            {(Object.keys(SORTS) as PieceSort[]).map((s) => (
              <option key={s} value={s}>
                {SORTS[s]}
              </option>
            ))}
          </select>
        </label>
      </div>
      {pieces.pieces === null ? (
        <Inline gap="3" align="center" role="status">
          <Spinner size="sm" decorative />
          <Text tone="muted">Loading your pieces…</Text>
        </Inline>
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
          {shown.map((piece) => {
            const v = rates.rates ? valuePiece(piece, rates.rates) : null;
            return (
              <li key={piece.id}>
                <a className="piece-link" href={`#/pieces/${piece.id}`}>
                  <PieceCard>
                    <Photo
                      store={pieces.store}
                      id={piece.photoIds[0]}
                      alt=""
                      className="thumb"
                    />
                    <span className="piece-main">
                      <span className="piece-name">{piece.name}</span>
                      <span className="small muted">
                        {PIECE_TYPES[piece.type]} ·{" "}
                        {standardName(piece.metal, piece.fineness)} ·{" "}
                        {formatGrams(piece.weightMg)}
                      </span>
                    </span>
                    {v && piece.status === "owned" && (
                      <span className="piece-value">
                        <Money fils={v.value} />
                        <Gain fils={v.gain} ratio={v.gainRatio} />
                      </span>
                    )}
                    {!v && rates.rates && piece.status === "owned" && (
                      <span className="piece-value small muted">
                        No {standardName(piece.metal, piece.fineness)} rate yet
                      </span>
                    )}
                  </PieceCard>
                </a>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
