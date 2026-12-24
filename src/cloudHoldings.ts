// Investments in the signed-in account. Row-level security limits every read and write to
// the person's own rows.
import type { SupabaseClient } from "@supabase/supabase-js";
import { isUuid, legacyUuid } from "./cloudRows.ts";
import { entryToRow, holdingToRow, rowToHolding } from "./holdingRows.ts";
import type { StoredHolding } from "./holdingRows.ts";
import type { HoldingStore } from "./holdingStore.ts";
import type { Holding } from "./holdings.ts";

const HOLDINGS = "zewar_holdings";
const ENTRIES = "zewar_holding_entries";

async function done(
  request: PromiseLike<{ error: { message: string } | null }>,
): Promise<void> {
  const { error } = await request;
  if (error) throw new Error(error.message);
}

export function createCloudHoldings(
  supabase: SupabaseClient,
  userId: string,
): HoldingStore {
  return {
    async list() {
      const { data, error } = await supabase
        .from(HOLDINGS)
        .select(`*, entries:${ENTRIES}(*)`);
      if (error) throw new Error(error.message);
      return ((data ?? []) as StoredHolding[])
        .map(rowToHolding)
        .filter((h): h is Holding => h !== null);
    },
    save: (holding) =>
      done(supabase.from(HOLDINGS).upsert(holdingToRow(holding))),
    remove: (id) => done(supabase.from(HOLDINGS).delete().eq("id", id)),
    saveEntry: (holdingId, entry) =>
      done(supabase.from(ENTRIES).upsert(entryToRow(holdingId, entry))),
    removeEntry: (_holdingId, entryId) =>
      done(supabase.from(ENTRIES).delete().eq("id", entryId)),
    async adoptId(id) {
      return isUuid(id) ? id : legacyUuid(userId, id);
    },
  };
}
