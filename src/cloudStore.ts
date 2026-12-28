// The synced store: pieces in Postgres and photos in the private piece-photos bucket,
// behind the same interface as the on-device store. Row-level security limits every
// read and write to the signed-in person's own rows and files.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Piece } from "./metals.ts";
import { savedThumbs } from "./savedThumbs.ts";
import { THUMB_SIDE, shrinkPhoto } from "./store.ts";
import type { PieceStore } from "./store.ts";
import {
  isUuid,
  legacyUuid,
  photoPath,
  pieceToRow,
  rowToPiece,
  thumbPath,
  type PhotoRow,
  type PieceRow,
} from "./cloudRows.ts";

const BUCKET = "piece-photos";
// A photo never changes once it's saved: a new one gets a new id. So browsers may keep it.
const KEEP = "31536000";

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
  // Where each photo is, from the last time its row was read.
  const paths = new Map<string, string>();
  const keepThumb = savedThumbs.keeper();

  async function photoRows(pieceId?: string): Promise<PhotoRow[]> {
    let query = supabase
      .from("zewar_piece_photos")
      .select("id, piece_id, storage_path, position");
    if (pieceId) query = query.eq("piece_id", pieceId);
    const { data, error } = await query;
    fail(error);
    const rows = (data ?? []) as PhotoRow[];
    for (const r of rows) paths.set(r.id, r.storage_path);
    return rows;
  }

  async function pathOf(id: string): Promise<string | null> {
    const known = paths.get(id);
    if (known) return known;
    const { data, error } = await supabase
      .from("zewar_piece_photos")
      .select("storage_path")
      .eq("id", id)
      .maybeSingle();
    fail(error);
    return (data as { storage_path: string } | null)?.storage_path ?? null;
  }

  async function download(path: string): Promise<Blob | null> {
    const { data, error } = await supabase.storage.from(BUCKET).download(path);
    return error ? null : data;
  }

  const upload = (path: string, blob: Blob) =>
    supabase.storage.from(BUCKET).upload(path, blob, {
      contentType: "image/jpeg",
      cacheControl: KEEP,
      upsert: true,
    });

  /** Makes and saves a photo's small copy. Without one the photo itself is used. */
  async function makeThumb(id: string, photo: Blob, path: string) {
    try {
      const small = await shrinkPhoto(photo, THUMB_SIDE);
      await keepThumb(id, small);
      await upload(thumbPath(path), small);
      return small;
    } catch {
      return photo;
    }
  }

  /** Deletes the files of photos whose rows are gone. */
  async function removeFiles(rows: readonly PhotoRow[]): Promise<void> {
    if (!rows.length) return;
    // A file left behind is harmless and private; the row is what the app reads.
    await supabase.storage
      .from(BUCKET)
      .remove(rows.flatMap((r) => [r.storage_path, thumbPath(r.storage_path)]))
      .catch(() => {});
    for (const r of rows) for (const kept of [cache, paths]) kept.delete(r.id);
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
    await removeFiles(rows);
  }

  return {
    async list() {
      const [{ data, error }, photos] = await Promise.all([
        supabase.from("zewar_pieces").select("*"),
        photoRows(),
      ]);
      fail(error);
      void savedThumbs.keepOnly(new Set(photos.map((p) => p.id)));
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
      const [{ error }, existing] = await Promise.all([
        supabase.from("zewar_pieces").upsert(pieceToRow(piece)),
        photoRows(piece.id),
      ]);
      fail(error);
      const keep = new Set(piece.photoIds);
      await deletePhotoRows(existing.filter((r) => !keep.has(r.id)));
      const known = new Map(existing.map((r) => [r.id, r]));
      const added: PhotoRow[] = [];
      await Promise.all(
        piece.photoIds.map(async (id, position) => {
          const row = known.get(id);
          if (row) {
            if (row.position === position) return;
            const { error: moveError } = await supabase
              .from("zewar_piece_photos")
              .update({ position })
              .eq("id", id);
            return fail(moveError);
          }
          const blob = pending.get(id);
          if (!blob) return;
          const path = photoPath(userId, piece.id, id);
          const [{ error: uploadError }] = await Promise.all([
            upload(path, blob),
            makeThumb(id, blob, path),
          ]);
          fail(uploadError);
          added.push({ id, piece_id: piece.id, storage_path: path, position });
        }),
      );
      if (!added.length) return;
      const { error: rowError } = await supabase
        .from("zewar_piece_photos")
        .insert(added);
      fail(rowError);
      for (const { id, storage_path } of added) {
        cache.set(id, pending.get(id)!);
        paths.set(id, storage_path);
        pending.delete(id);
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
      await removeFiles(photos);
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
      const path = await pathOf(id);
      const photo = path && (await download(path));
      if (!photo) return null;
      cache.set(id, photo);
      return photo;
    },

    async getThumb(id) {
      const ready = await savedThumbs.get(id);
      if (ready) return ready;
      const path = await pathOf(id);
      const small = path && (await download(thumbPath(path)));
      if (small) {
        await keepThumb(id, small);
        return small;
      }
      // Photos saved before small copies existed get theirs the first time they're listed.
      const photo = await this.getPhoto(id);
      return photo && path ? makeThumb(id, photo, path) : photo;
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
