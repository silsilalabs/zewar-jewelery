// The synced store: pieces in Postgres and photos in the private piece-photos bucket,
// behind the same interface as the on-device store. Row-level security limits every
// read and write to the signed-in person's own rows and files.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Piece } from "./metals.ts";
import type { PieceStore } from "./store.ts";
import {
  isUuid,
  legacyUuid,
  photoPath,
  pieceToRow,
  rowToPiece,
  type PhotoRow,
  type PieceRow,
} from "./cloudRows.ts";

const BUCKET = "piece-photos";

function fail(error: { message: string } | null): void {
  if (error) throw new Error(error.message);
}

export function createCloudStore(
  supabase: SupabaseClient,
  userId: string,
): PieceStore {
  // Photos added in the form wait here until their piece is saved, because a photo
  // row needs its piece to exist first.
  const pending = new Map<string, Blob>();
  // Downloaded photos, so a page doesn't fetch the same file twice.
  const cache = new Map<string, Blob>();

  async function photoRows(pieceId?: string): Promise<PhotoRow[]> {
    let query = supabase
      .from("zewar_piece_photos")
      .select("id, piece_id, storage_path, position");
    if (pieceId) query = query.eq("piece_id", pieceId);
    const { data, error } = await query;
    fail(error);
    return (data ?? []) as PhotoRow[];
  }

  async function deletePhotoRows(rows: readonly PhotoRow[]): Promise<void> {
    if (!rows.length) return;
    const { error } = await supabase
      .from("zewar_piece_photos")
      .delete()
      .in(
        "id",
        rows.map((r) => r.id),
      );
    fail(error);
    // A file left behind is harmless and private; the row is what the app reads.
    await supabase.storage
      .from(BUCKET)
      .remove(rows.map((r) => r.storage_path))
      .catch(() => {});
    for (const r of rows) cache.delete(r.id);
  }

  return {
    async list() {
      const [{ data, error }, photos] = await Promise.all([
        supabase.from("zewar_pieces").select("*"),
        photoRows(),
      ]);
      fail(error);
      return ((data ?? []) as PieceRow[])
        .map((row) => rowToPiece(row, photos))
        .filter((p): p is Piece => p !== null);
    },

    async get(id) {
      const [{ data, error }, photos] = await Promise.all([
        supabase.from("zewar_pieces").select("*").eq("id", id).maybeSingle(),
        photoRows(id),
      ]);
      fail(error);
      return data ? rowToPiece(data as PieceRow, photos) : null;
    },

    async save(piece) {
      const { error } = await supabase
        .from("zewar_pieces")
        .upsert(pieceToRow(piece));
      fail(error);
      const existing = await photoRows(piece.id);
      const keep = new Set(piece.photoIds);
      await deletePhotoRows(existing.filter((r) => !keep.has(r.id)));
      const known = new Map(existing.map((r) => [r.id, r]));
      for (const [position, id] of piece.photoIds.entries()) {
        const row = known.get(id);
        if (row) {
          if (row.position !== position) {
            const { error: moveError } = await supabase
              .from("zewar_piece_photos")
              .update({ position })
              .eq("id", id);
            fail(moveError);
          }
          continue;
        }
        const blob = pending.get(id);
        if (!blob) continue;
        const path = photoPath(userId, piece.id, id);
        const { error: uploadError } = await supabase.storage
          .from(BUCKET)
          .upload(path, blob, { contentType: "image/jpeg", upsert: true });
        fail(uploadError);
        const { error: rowError } = await supabase
          .from("zewar_piece_photos")
          .insert({ id, piece_id: piece.id, storage_path: path, position });
        fail(rowError);
        pending.delete(id);
        cache.set(id, blob);
      }
    },

    async remove(id) {
      const photos = await photoRows(id);
      const { error } = await supabase
        .from("zewar_pieces")
        .delete()
        .eq("id", id);
      fail(error);
      // The photo rows went with the piece; their files are removed here.
      await supabase.storage
        .from(BUCKET)
        .remove(photos.map((p) => p.storage_path))
        .catch(() => {});
    },

    async adoptId(id) {
      return isUuid(id) ? id : legacyUuid(userId, id);
    },

    async putPhoto(blob) {
      const id = crypto.randomUUID();
      pending.set(id, blob);
      return id;
    },

    async getPhoto(id) {
      const waiting = pending.get(id) ?? cache.get(id);
      if (waiting) return waiting;
      const { data: row, error } = await supabase
        .from("zewar_piece_photos")
        .select("storage_path")
        .eq("id", id)
        .maybeSingle();
      fail(error);
      if (!row) return null;
      const { data, error: downloadError } = await supabase.storage
        .from(BUCKET)
        .download((row as { storage_path: string }).storage_path);
      if (downloadError || !data) return null;
      cache.set(id, data);
      return data;
    },

    async removePhoto(id) {
      if (pending.delete(id)) return;
      const { data, error } = await supabase
        .from("zewar_piece_photos")
        .select("id, piece_id, storage_path, position")
        .eq("id", id);
      fail(error);
      await deletePhotoRows((data ?? []) as PhotoRow[]);
    },
  };
}
