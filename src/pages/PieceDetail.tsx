import { useState } from "react";
import { formatGrams, formatMoney, rateFor, valuePiece } from "../gold.ts";
import { CONDITIONS, PIECE_TYPES, STATUSES } from "../pieces.ts";
import type { PiecesState } from "../usePieces.ts";
import type { RatesState } from "../useRates.ts";
import { Gain, Money, Photo } from "../ui.tsx";

function date(value: string | null): string {
  return value
    ? new Date(`${value}T00:00:00`).toLocaleDateString("en-AE", {
        dateStyle: "medium",
      })
    : "Not recorded";
}

export function PieceDetail({
  id,
  pieces,
  rates,
}: {
  id: string;
  pieces: PiecesState;
  rates: RatesState;
}) {
  const [confirming, setConfirming] = useState(false);
  const piece = pieces.pieces?.find((p) => p.id === id);
  if (pieces.pieces === null) {
    return (
      <main className="wrap content">
        <p role="status">Loading…</p>
      </main>
    );
  }
  if (!piece) {
    return (
      <main className="wrap content">
        <h1 id="page-title" tabIndex={-1}>
          Piece not found
        </h1>
        <p>
          It may have been deleted. <a href="#/pieces">Back to your pieces</a>
        </p>
      </main>
    );
  }
  const v = rates.rates ? valuePiece(piece, rates.rates) : null;
  async function remove() {
    await pieces.remove(id);
    location.hash = "#/pieces";
  }
  return (
    <main className="wrap content">
      <p className="eyebrow">
        <a href="#/pieces">Pieces</a>
      </p>
      <div className="title-row">
        <h1 id="page-title" tabIndex={-1}>
          {piece.name}
        </h1>
        <a className="secondary" href={`#/pieces/${id}/edit`}>
          Edit
        </a>
      </div>
      {piece.photoIds.length > 0 && (
        <ul className="gallery" aria-label="Photos">
          {piece.photoIds.map((photo, i) => (
            <li key={photo}>
              <Photo
                store={pieces.store}
                id={photo}
                alt={`${piece.name}, photo ${i + 1}`}
                className="gallery-photo"
              />
            </li>
          ))}
        </ul>
      )}
      {!v && piece.status === "owned" && (
        <p className="muted">
          There's no {piece.karat}K rate yet, so this piece isn't valued.
          Refresh the live price or{" "}
          <a href="#/rates">add your jeweller's {piece.karat}K rate</a>.
        </p>
      )}
      {v && rates.rates && piece.status === "owned" && (
        <section className="panel" aria-labelledby="value-title">
          <div className="panel-body">
            <h2 id="value-title" className="sr-only">
              Value
            </h2>
            <div className="stats">
              <div className="stat hero">
                <span className="stat-label">Worth today</span>
                <span className="stat-value">
                  <Money fils={v.value} />
                </span>
                <Gain fils={v.gain} ratio={v.gainRatio} />
              </div>
              <div className="stat">
                <span className="stat-label">You paid</span>
                <span className="stat-value">
                  <Money fils={v.cost} />
                </span>
              </div>
            </div>
            <p className="small muted">
              {formatGrams(piece.goldWeightMg)} of {piece.karat}K at{" "}
              {formatMoney(rateFor(rates.rates, piece.karat) ?? 0)} a gram
              {piece.stonesValue
                ? `, plus ${formatMoney(piece.stonesValue)} for stones`
                : ""}
              .
              {v.breakEvenSpot !== null &&
                ` It covers its cost once fine gold reaches ${formatMoney(v.breakEvenSpot)} a gram.`}
            </p>
          </div>
        </section>
      )}
      <section className="panel" aria-labelledby="facts-title">
        <div className="panel-body">
          <h2 id="facts-title">Details</h2>
          <dl className="facts">
            <dt>Type</dt>
            <dd>{PIECE_TYPES[piece.type]}</dd>
            <dt>Karat</dt>
            <dd>{piece.karat}K</dd>
            <dt>Gold weight</dt>
            <dd>{formatGrams(piece.goldWeightMg)}</dd>
            {piece.grossWeightMg !== null && (
              <>
                <dt>Total weight</dt>
                <dd>{formatGrams(piece.grossWeightMg)}</dd>
              </>
            )}
            <dt>Bought</dt>
            <dd>
              {date(piece.purchaseDate)}
              {piece.purchasedFrom && ` from ${piece.purchasedFrom}`}
            </dd>
            <dt>Paid</dt>
            <dd>
              <Money fils={piece.pricePaid} />
              {piece.makingCharges !== null &&
                ` (making charges ${formatMoney(piece.makingCharges)})`}
            </dd>
            <dt>Condition</dt>
            <dd>{CONDITIONS[piece.condition]}</dd>
            <dt>Status</dt>
            <dd>
              {STATUSES[piece.status]}
              {piece.status === "sold" &&
                ` on ${date(piece.soldDate)} for ${formatMoney(piece.soldPrice ?? 0)}`}
            </dd>
            {piece.tags.length > 0 && (
              <>
                <dt>Tags</dt>
                <dd>{piece.tags.join(", ")}</dd>
              </>
            )}
          </dl>
          {piece.notes && <p className="notes">{piece.notes}</p>}
        </div>
        <div className="panel-footer">
          {confirming ? (
            <>
              <span>Delete this piece and its photos?</span>
              <button type="button" className="danger" onClick={remove}>
                Delete
              </button>
              <button type="button" onClick={() => setConfirming(false)}>
                Keep it
              </button>
            </>
          ) : (
            <button
              type="button"
              className="text-button"
              onClick={() => setConfirming(true)}
            >
              Delete piece
            </button>
          )}
        </div>
      </section>
    </main>
  );
}
