import { useState } from "react";
import { Pencil } from "lucide-react";
import {
  Button,
  ConfirmDialog,
  Grid,
  Inline,
  Link,
  Panel,
  PanelBody,
  PanelFooter,
  PanelHeading,
  Spinner,
  Stat,
  Tag,
  Text,
  VisuallyHidden,
  ButtonLink,
} from "@silsilalabs/ui";
import {
  METAL_NAMES,
  formatGrams,
  formatMoney,
  isBullion,
  purityLabel,
  rateFor,
  standardName,
  valuePiece,
} from "../metals.ts";
import { CONDITIONS, PIECE_TYPES, STATUSES } from "../pieces.ts";
import type { PiecesState } from "../usePieces.ts";
import type { RatesState } from "../useRates.ts";
import { Gain, Money, PageHeader, Photo } from "../ui.tsx";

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
      <div className="page">
        <Inline gap="3" align="center" role="status">
          <Spinner size="sm" decorative />
          <Text tone="muted">Loading…</Text>
        </Inline>
      </div>
    );
  }
  if (!piece) {
    return (
      <div className="page">
        <PageHeader
          title="Piece not found"
          description={
            <>
              It may have been deleted.{" "}
              <Link href="#/pieces">Back to your pieces</Link>
            </>
          }
        />
      </div>
    );
  }
  const v = rates.rates ? valuePiece(piece, rates.rates) : null;
  async function remove() {
    await pieces.remove(id);
    location.hash = "#/pieces";
  }
  return (
    <div className="page">
      <PageHeader
        back={{ href: "#/pieces", label: "Pieces" }}
        title={piece.name}
        actions={
          <ButtonLink
            variant="secondary"
            leadingIcon={Pencil}
            href={`#/pieces/${id}/edit`}
          >
            Edit
          </ButtonLink>
        }
      />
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
        <Text tone="muted">
          There's no {standardName(piece.metal, piece.fineness)} rate yet, so
          this piece isn't valued. Refresh the live prices or{" "}
          <Link href="#/rates">add your own rate for it</Link>.
        </Text>
      )}
      {v && rates.rates && piece.status === "owned" && (
        <Panel aria-labelledby="value-title">
          <PanelBody>
            <VisuallyHidden as="div">
              <h2 id="value-title">Value</h2>
            </VisuallyHidden>
            <Grid className="stats" minItemWidth="11rem" gap="4">
              <Stat
                hero
                label="Worth today"
                value={<Money fils={v.value} size="lg" />}
                delta={<Gain fils={v.gain} ratio={v.gainRatio} />}
              />
              <Stat
                label="You paid"
                value={<Money fils={v.cost} size="lg" />}
              />
            </Grid>
            <Text variant="caption" tone="muted">
              {formatGrams(piece.weightMg)} of{" "}
              {standardName(piece.metal, piece.fineness)} at{" "}
              {formatMoney(
                rateFor(rates.rates, piece.metal, piece.fineness) ?? 0,
              )}{" "}
              a gram
              {piece.stonesValue
                ? `, plus ${formatMoney(piece.stonesValue)} for stones`
                : ""}
              .
              {v.breakEvenSpot !== null &&
                ` It covers its cost once fine ${METAL_NAMES[piece.metal].toLowerCase()} reaches ${formatMoney(v.breakEvenSpot)} a gram.`}
            </Text>
          </PanelBody>
        </Panel>
      )}
      <Panel aria-labelledby="facts-title">
        <PanelHeading title={<span id="facts-title">Details</span>} />
        <PanelBody>
          <dl className="facts">
            <dt>Type</dt>
            <dd>{PIECE_TYPES[piece.type]}</dd>
            <dt>Metal</dt>
            <dd>{METAL_NAMES[piece.metal]}</dd>
            <dt>{piece.metal === "gold" ? "Karat" : "Purity"}</dt>
            <dd>
              {purityLabel(piece.metal, piece.fineness)}
              {piece.metal === "gold" ? ` (${piece.fineness} fine)` : ""}
            </dd>
            <dt>{METAL_NAMES[piece.metal]} weight</dt>
            <dd>{formatGrams(piece.weightMg)}</dd>
            {piece.mint && (
              <>
                <dt>Mint or brand</dt>
                <dd>{piece.mint}</dd>
              </>
            )}
            {piece.serial && (
              <>
                <dt>Serial number</dt>
                <dd>{piece.serial}</dd>
              </>
            )}
            {piece.heldAsSavings && (
              <>
                <dt>Kept as</dt>
                <dd>Savings, not worn</dd>
              </>
            )}
            {!piece.includeInSifr && (
              <>
                <dt>Sifr</dt>
                <dd>Not counted in Sifr's Net Worth</dd>
              </>
            )}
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
                ` (${isBullion(piece) ? "premium" : "making charges"} ${formatMoney(piece.makingCharges)})`}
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
                <dd>
                  <Inline gap="2" wrap>
                    {[...new Set(piece.tags)].map((tag) => (
                      <Tag key={tag}>{tag}</Tag>
                    ))}
                  </Inline>
                </dd>
              </>
            )}
          </dl>
          {piece.notes && <Text className="notes">{piece.notes}</Text>}
        </PanelBody>
        <PanelFooter>
          <Button variant="text" onClick={() => setConfirming(true)}>
            Delete piece
          </Button>
        </PanelFooter>
      </Panel>
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        tone="danger"
        title="Delete this piece?"
        description="The piece and its photos are deleted. This can't be undone."
        confirmLabel="Delete"
        cancelLabel="Keep it"
        onConfirm={remove}
      />
    </div>
  );
}
