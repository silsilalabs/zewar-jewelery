# Zewar and Sifr

Sifr shows gold in net worth in one of two ways:

1. **Linked:** the person connects their Zewar account, and Sifr shows the portfolio's value, refreshed from Zewar. Nothing is typed twice.
2. **Simple entries in Sifr:** for people without Zewar, a gold asset in Sifr can hold a karat and a weight, and Sifr values it at today's rate.

Both appear under Sifr's existing **Gold & Precious Metals** net worth category (`qadr_net_worth_items.category = 'gold'`). Nothing in this document is built in Sifr yet; it's the proposal for review.

## 1. Simple gold entries in Sifr

Today a Sifr gold asset holds a hand-entered value. The change lets it hold weight and karat instead.

### Sifr schema change (proposed, not applied)

```sql
alter table public.qadr_net_worth_items
  add column gold_weight_mg bigint
    check (gold_weight_mg is null or gold_weight_mg > 0),
  add column gold_karat smallint
    check (gold_karat is null or gold_karat in (24, 22, 21, 18, 14, 9)),
  add column value_source text not null default 'manual'
    check (value_source in ('manual', 'gold_rate', 'zewar')),
  add constraint qadr_net_worth_items_gold_rate_fields check (
    value_source <> 'gold_rate'
    or (category = 'gold' and gold_weight_mg is not null and gold_karat is not null)
  );
```

Existing rows default to `manual`, so nothing about current assets changes.

### Sifr app change (proposed)

- In the asset editor, when the category is Gold, offer **Value from weight**: karat and grams. The value field then shows the live value and can't be typed in.
- On opening net worth, Sifr fetches the spot price (same source as Zewar), sets `current_value` for each `gold_rate` item, and adds a snapshot at most once a day so the net worth chart moves with the gold price.
- If the price can't be fetched, the last value stays and the item says when it was last priced.
- The gold arithmetic (`src/gold.ts`, `src/prices.ts` in Zewar) is copied into Sifr as `src/gold/`. Once a third app needs it, it moves into a shared package.

## 2. Linking a Zewar account

Zewar and Sifr have separate Supabase projects and separate accounts (see [plan.md](plan.md)), so linking is a one-time code exchange that gives Sifr a read-only token for one person's portfolio summary.

### Flow

1. **In Zewar**, signed in: Account > Connected apps > **Connect Sifr**. Zewar shows a one-time code such as `ZW-7K3P-9QX2`, valid for 10 minutes. Zewar stores only a hash of it.
2. **In Sifr**: Net worth > Add > **Gold from Zewar**, enter the code. Sifr's edge function `zewar-link` sends the code to Zewar's edge function `link-exchange`.
3. Zewar checks the code (unused, unexpired, at most 5 tries), records a link (owner, "Sifr", scope `summary:read`, hash of a new 32-byte token) and returns the token once.
4. Sifr stores the token in `qadr_zewar_links`, a table with row level security that allows no browser access; only its edge functions read it with the service role. Sifr creates one net worth item with `value_source = 'zewar'`, read-only in Sifr's editor.
5. **Refresh:** Sifr's edge function `zewar-sync` runs when net worth opens (at most every 15 minutes) and daily from `pg_cron`. It calls Zewar's `portfolio-summary` with the token, updates the item's value, and writes a daily snapshot.
6. **Disconnect** from either side. In Sifr it calls Zewar's `link-revoke` and deletes the token. In Zewar, Connected apps lists the link with a **Disconnect** button. When a token stops working, Sifr keeps the last value, switches the item to `manual`, and says Zewar was disconnected.

### What Sifr receives

```json
{
  "asOf": "2027-01-05T10:00:00Z",
  "currency": "AED",
  "rateBasis": "spot",
  "spotFilsPerFineGram": 40000,
  "valueFils": 1234500,
  "costFils": 1100000,
  "fineGoldMg": 30120,
  "pieceCount": 7,
  "byKarat": [{ "karat": 22, "weightMg": 25000, "valueFils": 916000 }]
}
```

No photos, notes, shops, purchase dates or piece names leave Zewar. A later option could share a list of piece names and values, off by default.

### Why not shared sign-in or OAuth

- Shared sign-in means one Supabase project; see the trade-off in [plan.md](plan.md).
- Supabase Auth can act as an OAuth server, which would give a standard consent screen. It's a heavier setup for two first-party apps and newer than the rest of the stack. The code exchange can move to OAuth later without changing what Sifr stores.

### Security notes

- The token only reads one summary. It can't read pieces, photos or anything else, and can't write.
- Tokens and codes are stored hashed in Zewar. The token sits only in Sifr's edge-function-only table, never in the browser.
- Codes expire after 10 minutes and lock after 5 wrong tries.
- Sifr's edge functions call Zewar's at a fixed address from an environment variable, never one taken from a request.

## Work list once approved

Zewar:

- [ ] Supabase project and the stage-2 schema
- [ ] `zewar_link_codes` and `zewar_links` tables; `link-exchange`, `portfolio-summary` and `link-revoke` edge functions
- [ ] Connected apps screen

Sifr:

- [ ] The `qadr_net_worth_items` columns above and `qadr_zewar_links`
- [ ] Value-from-weight in the gold asset editor and daily repricing
- [ ] Gold from Zewar: code entry, `zewar-link` and `zewar-sync` edge functions, disconnect
