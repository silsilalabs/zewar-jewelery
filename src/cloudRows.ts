// Converts between a Piece in the app and a row of public.zewar_pieces. Pure, so tests run it directly.
import type { Piece } from "./metals.ts";
import { normalizePiece } from "./pieces.ts";

export type PieceRow = {
  id: string;
  name: string;
  type: string;
  metal: string;
  fineness: number;
  weight_mg: number;
  gross_weight_mg: number | null;
  purchase_date: string | null;
  purchased_from: string;
  price_paid: number;
  making_charges: number | null;
  stones_value: number | null;
  mint: string;
  serial: string;
  held_as_savings: boolean;
  include_in_sifr?: boolean;
  condition: string;
  status: string;
  sold_date: string | null;
  sold_price: number | null;
  notes: string;
  tags: string[];
  icon?: string | null;
  created_at?: string;
  updated_at?: string;
};

export type PhotoRow = {
  id: string;
  piece_id: string;
  storage_path: string;
  position: number;
};

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isUuid(value: string): boolean {
  return UUID.test(value);
}

/**
 * A stable UUID for a piece id the database can't hold, such as an older on-device id.
 * Mixed with the owner's id so two people's pieces never land on the same row.
 */
export async function legacyUuid(userId: string, id: string): Promise<string> {
  const bytes = new Uint8Array(
    await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(`zewar-piece:${userId}:${id}`),
    ),
  ).slice(0, 16);
  bytes[6] = (bytes[6] & 0x0f) | 0x80; // version 8: a custom, name-based UUID
  bytes[8] = (bytes[8] & 0x3f) | 0x80; // RFC 9562 variant
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** The columns to write for a piece. The owner is set by the database from the signed-in user. */
export function pieceToRow(piece: Piece): PieceRow {
  return {
    id: piece.id,
    name: piece.name.trim().slice(0, 120) || "Untitled piece",
    type: piece.type,
    metal: piece.metal,
    fineness: piece.fineness,
    weight_mg: piece.weightMg,
    // The database refuses a total weight below the metal weight, so such a value is dropped.
    gross_weight_mg:
      piece.grossWeightMg !== null && piece.grossWeightMg >= piece.weightMg
        ? piece.grossWeightMg
        : null,
    purchase_date: piece.purchaseDate,
    purchased_from: piece.purchasedFrom.slice(0, 120),
    price_paid: piece.pricePaid,
    making_charges:
      piece.makingCharges !== null && piece.makingCharges <= piece.pricePaid
        ? piece.makingCharges
        : null,
    stones_value: piece.stonesValue,
    mint: piece.mint.slice(0, 120),
    serial: piece.serial.slice(0, 60),
    held_as_savings:
      piece.heldAsSavings && piece.type !== "coin" && piece.type !== "bar",
    include_in_sifr: piece.includeInSifr,
    condition: piece.condition,
    status: piece.status,
    sold_date: piece.status === "sold" ? piece.soldDate : null,
    sold_price: piece.status === "sold" ? (piece.soldPrice ?? 0) : null,
    notes: piece.notes.slice(0, 4000),
    tags: piece.tags.slice(0, 20),
    icon: piece.icon,
  };
}

/** A row and its photos back to a Piece. Photo ids are the photo rows' ids, in position order. */
export function rowToPiece(
  row: PieceRow,
  photos: readonly PhotoRow[],
): Piece | null {
  return normalizePiece({
    id: row.id,
    name: row.name,
    type: row.type,
    metal: row.metal,
    fineness: row.fineness,
    weightMg: Number(row.weight_mg),
    grossWeightMg:
      row.gross_weight_mg === null ? null : Number(row.gross_weight_mg),
    purchaseDate: row.purchase_date,
    purchasedFrom: row.purchased_from,
    pricePaid: Number(row.price_paid),
    makingCharges:
      row.making_charges === null ? null : Number(row.making_charges),
    stonesValue: row.stones_value === null ? null : Number(row.stones_value),
    mint: row.mint,
    serial: row.serial,
    heldAsSavings: row.held_as_savings,
    includeInSifr: row.include_in_sifr !== false,
    condition: row.condition,
    status: row.status,
    soldDate: row.sold_date,
    soldPrice: row.sold_price === null ? null : Number(row.sold_price),
    notes: row.notes,
    tags: row.tags,
    icon: row.icon,
    photoIds: [...photos]
      .filter((p) => p.piece_id === row.id)
      .sort((a, b) => a.position - b.position)
      .map((p) => p.id),
    created: row.created_at,
    updated: row.updated_at,
  });
}

/** Where a photo lives in the private bucket: owner, piece, photo. The bucket's policies check the first part. */
export function photoPath(
  userId: string,
  pieceId: string,
  photoId: string,
): string {
  return `${userId}/${pieceId}/${photoId}.jpg`;
}

/** Where the small copy of a photo lives, beside the photo itself. Lists show this one. */
export function thumbPath(storagePath: string): string {
  return storagePath.replace(/\.jpg$/, "-thumb.jpg");
}
