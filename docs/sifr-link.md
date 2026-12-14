# Zewar and Sifr

Sifr values gold, silver, platinum and palladium on its own. Zewar is an optional add-on for people who want the detail.

1. **Metals in Sifr, no Zewar needed:** a metal holding in Sifr has a name, metal, purity (karat for gold), grams and, if you like, what you paid. Sifr shows what it's worth today in AED and the gain or loss, and it counts toward net worth.
2. **Connect Zewar (optional):** in Sifr's settings. Linked Zewar holdings show in Sifr as read-only totals; editing happens in Zewar.
3. **Move into Zewar (optional):** after linking, Sifr offers to move its own metal holdings into Zewar, so nothing is counted twice.
4. **One price source:** both apps use the same prices and the same arithmetic, so a gram of 22K gold or sterling silver is worth the same in both.

Everything appears under Sifr's existing **Gold & Precious Metals** net worth category (`qadr_net_worth_items.category = 'gold'`).

## 1. Metal holdings in Sifr

A Sifr asset can be valued **by weight**: metal, purity, grams and, if you like, what was paid. The details sit in `qadr_net_worth_metal_holdings`, one row per asset. Sifr fetches the live price (xaus.com, free and keyless, the same source as Zewar), shows the value and the gain or loss, and records today's value once a day as an ordinary valuation, so net worth totals and history move with the price. A person can still type a value by hand.

## 2. Linking a Zewar account

Zewar and Sifr have separate Supabase projects and separate accounts (see [plan.md](plan.md)), so linking is a one-time code exchange that gives Sifr a read-only token for one person's portfolio summary.

### Flow

1. **In Zewar**, signed in: Account > Connected apps > **Connect Sifr**. Zewar shows a one-time code such as `ZW-7K3P-9QX2-M4TD`, valid for 10 minutes. The first group finds the code; the rest is the secret, stored only as a hash.
2. **In Sifr**: Settings > **Connect Zewar**, enter the code. Sifr's edge function `zewar-link` sends it to Zewar's edge function `sifr` (`action: "exchange"`).
3. Zewar checks the code (unused, unexpired, fewer than 5 wrong secrets), records a link holding a hash of a new 32-byte token, and returns the token once. A new link replaces an earlier one.
4. Sifr stores the token in `qadr_zewar_links`, where the browser can read the link's status but never the token; only Sifr's edge function reads the token, with the service role. Sifr creates one net worth item, "Zewar", in the Gold & Precious Metals category. It's read-only in Sifr and is edited in Zewar.
5. **Refresh:** when net worth opens (at most every 15 minutes), Sifr asks its `zewar-link` function to sync, which calls Zewar's `sifr` function with `action: "summary"`. The answer is totals for each metal and purity. Sifr values them with the same live price it uses for its own metals and records the value once a day, like its own weighed items.
6. **Disconnect** from either side. In Sifr it calls Zewar's `revoke` and deletes the token. In Zewar, Connected apps has **Disconnect Sifr**. When a token stops working, Sifr keeps the last value and says Zewar was disconnected.

### Moving Sifr's holdings into Zewar (optional)

For a day after linking, if Sifr has its own weighed metal items, it offers once to move them into Zewar.

- **Move:** Sifr sends each holding's id, name, metal, purity, grams and amount paid (`action: "import"`). Zewar stores the Sifr id with each piece it creates (unique per owner), so sending the same holding twice adds it once. Zewar answers with the Sifr ids it has, and Sifr deletes only those items, so a lost answer or a failed delete is finished by trying again, without counting any gold twice.
- **Keep in Sifr:** both stay.

### What Sifr receives

```json
{
  "asOf": "2027-01-05T10:00:00Z",
  "canImport": true,
  "holdings": [
    {
      "metal": "gold",
      "fineness": 916,
      "pieceCount": 5,
      "weightMg": 61200,
      "stonesFils": 0,
      "costFils": 1650000
    },
    {
      "metal": "silver",
      "fineness": 925,
      "pieceCount": 2,
      "weightMg": 62206,
      "stonesFils": 0,
      "costFils": 24000
    }
  ]
}
```

No photos, notes, shops, purchase dates or piece names leave Zewar.

### Why not shared sign-in or OAuth

- Shared sign-in means one Supabase project; see the trade-off in [plan.md](plan.md).
- Supabase Auth can act as an OAuth server, which would give a standard consent screen. It's a heavier setup for two first-party apps and newer than the rest of the stack. The code exchange can move to OAuth later without changing what Sifr stores.

### Security notes

- The token only reads one summary. It can't read pieces, photos or anything else. The only write it can ever make is the one-time move above, which the person starts.
- Tokens and codes are stored hashed in Zewar. The token sits only in Sifr's edge-function-only table, never in the browser.
- Codes expire after 10 minutes and lock after 5 wrong tries.
- Sifr's edge function calls Zewar's at a fixed address from an environment variable, never one taken from a request.

## Work list once approved

Zewar:

- [x] Supabase project (`zewar`, free plan, ap-south-1)
- [x] Stage-2 schema run in that project
- [x] `zewar_link_codes` and `zewar_links` tables and the `sifr` edge function (exchange, summary, import, revoke)
- [x] Connected apps screen

Sifr:

- [x] Metal holdings by weight in the asset editor, gain or loss, and daily repricing
- [ ] `qadr_zewar_links`
- [ ] Connect Zewar in settings: code entry, the `zewar-link` edge function, disconnect
- [ ] The optional move into Zewar
