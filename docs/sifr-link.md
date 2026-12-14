# Zewar and Sifr

Sifr values gold on its own. Zewar is an optional add-on for people who want the detail.

1. **Gold in Sifr, no Zewar needed:** a gold holding in Sifr has a name, karat, grams and, if you like, what you paid. Sifr shows what it's worth today in AED and the gain or loss, and it counts toward net worth.
2. **Connect Zewar (optional):** in Sifr's settings. Linked Zewar gold shows in Sifr as read-only totals; editing happens in Zewar.
3. **Move into Zewar (optional):** after linking, Sifr offers to move its own gold holdings into Zewar, so nothing is counted twice.
4. **One gold price:** both apps use the same price source and the same gold arithmetic, so a gram of 22K is worth the same in both.

Everything appears under Sifr's existing **Gold & Precious Metals** net worth category (`qadr_net_worth_items.category = 'gold'`). Nothing in this document is built in Sifr yet; it's the proposal for review.

## 1. Gold holdings in Sifr

Today a Sifr gold asset holds a hand-entered value. The change lets it hold karat, weight and what was paid instead, and Sifr works out the value.

### Sifr schema change (proposed, not applied)

```sql
alter table public.qadr_net_worth_items
  add column gold_weight_mg bigint
    check (gold_weight_mg is null or gold_weight_mg > 0),
  add column gold_karat smallint
    check (gold_karat is null or gold_karat in (24, 22, 21, 18, 14, 9)),
  add column gold_cost_fils bigint
    check (gold_cost_fils is null or gold_cost_fils >= 0),
  add column value_source text not null default 'manual'
    check (value_source in ('manual', 'gold_rate', 'zewar')),
  add constraint qadr_net_worth_items_gold_rate_fields check (
    value_source <> 'gold_rate'
    or (category = 'gold' and gold_weight_mg is not null and gold_karat is not null)
  );
```

Existing rows default to `manual`, so nothing about current assets changes.

### Sifr app change (proposed)

- In the asset editor, when the category is Gold, offer **Value from weight**: name, karat, grams and an optional amount paid. The value field then shows today's value and can't be typed in. With an amount paid, the item also shows the gain or loss.
- A person can still type a value by hand, as today, if they don't know the weight.
- On opening net worth, Sifr fetches the gold price, sets `current_value` for each `gold_rate` item, and adds a snapshot at most once a day so the net worth chart moves with the gold price.
- If the price can't be fetched, the last value stays and the item says when it was last priced.

### One gold price for both apps

- Both apps fetch the same free spot price (xaus.com, AED per gram, no key) and turn it into karat rates with the same code: `src/gold.ts` and `src/prices.ts` from Zewar.
- At first that code is copied into Sifr as `src/gold/`, with the same tests. Once a third app needs it, it moves into a shared Silsila package.
- Each app fetches the price itself, so Sifr never depends on Zewar being up. Zewar's own jeweller rates stay in Zewar; Sifr uses the spot price unless a later version adds its own board rates.

## 2. Linking a Zewar account

Zewar and Sifr have separate Supabase projects and separate accounts (see [plan.md](plan.md)), so linking is a one-time code exchange that gives Sifr a read-only token for one person's portfolio summary.

### Flow

1. **In Zewar**, signed in: Account > Connected apps > **Connect Sifr**. Zewar shows a one-time code such as `ZW-7K3P-9QX2`, valid for 10 minutes. Zewar stores only a hash of it.
2. **In Sifr**: Settings > **Connect Zewar**, enter the code. Sifr's edge function `zewar-link` sends the code to Zewar's edge function `link-exchange`.
3. Zewar checks the code (unused, unexpired, at most 5 tries), records a link (owner, "Sifr", scope `summary:read`, hash of a new 32-byte token) and returns the token once.
4. Sifr stores the token in `qadr_zewar_links`, a table with row level security that allows no browser access; only its edge functions read it with the service role. Sifr creates one net worth item, "Zewar gold", with `value_source = 'zewar'`. It is read-only in Sifr: it shows the total, what was paid, the gain or loss and the split by karat, with an **Open in Zewar** link for edits.
5. **Refresh:** Sifr's edge function `zewar-sync` runs when net worth opens (at most every 15 minutes) and daily from `pg_cron`. It calls Zewar's `portfolio-summary` with the token, updates the item's value, and writes a daily snapshot.
6. **Disconnect** from either side. In Sifr it calls Zewar's `link-revoke` and deletes the token. In Zewar, Connected apps lists the link with a **Disconnect** button. When a token stops working, Sifr keeps the last value, switches the item to `manual`, and says Zewar was disconnected.

### Moving Sifr's holdings into Zewar (optional)

Right after linking, if Sifr has its own gold holdings, it asks once: "Move your 3 gold holdings into Zewar?" with **Move** and **Keep in Sifr**.

- **Move:** Sifr sends each holding's id, name, karat, grams and amount paid to Zewar's `import-holdings` edge function. Zewar stores the Sifr id with each piece it creates (unique per owner), so sending the same holding twice returns the piece it already made instead of a second one. Zewar answers with the Sifr ids it has, and Sifr deletes only those. If the answer is lost or the delete fails, the next attempt resends the rest and finishes the job without counting any gold twice. Until a holding is deleted in Sifr, Sifr leaves it out of net worth if Zewar has acknowledged it. The link token gets a second scope, `pieces:create`, for this step only; it stays until the move has finished, then is dropped.
- **Keep in Sifr:** both stay, and Sifr shows a short note on its gold holdings that Zewar may count some of the same gold, with the Move button again.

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

- The token only reads one summary. It can't read pieces, photos or anything else. The only write it can ever make is the one-time move above, which the person starts.
- Tokens and codes are stored hashed in Zewar. The token sits only in Sifr's edge-function-only table, never in the browser.
- Codes expire after 10 minutes and lock after 5 wrong tries.
- Sifr's edge functions call Zewar's at a fixed address from an environment variable, never one taken from a request.

## Work list once approved

Zewar:

- [x] Supabase project (`zewar`, free plan, ap-south-1)
- [ ] Stage-2 schema run in that project
- [ ] `import-holdings` edge function for the optional move
- [ ] `zewar_link_codes` and `zewar_links` tables; `link-exchange`, `portfolio-summary` and `link-revoke` edge functions
- [ ] Connected apps screen

Sifr:

- [ ] The `qadr_net_worth_items` columns above and `qadr_zewar_links`
- [ ] Gold holdings by weight in the asset editor, gain or loss, and daily repricing
- [ ] Copy of Zewar's gold code and tests as `src/gold/`
- [ ] Connect Zewar in settings: code entry, `zewar-link` and `zewar-sync` edge functions, disconnect
- [ ] The optional move into Zewar
