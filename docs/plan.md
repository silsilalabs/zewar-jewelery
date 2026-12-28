# Zewar plan

Zewar is the detailed gold and jewellery record in the Silsila Labs family. Sifr is the budget app; it can show a Zewar portfolio in its net worth, or hold simple gold entries of its own for people who don't use Zewar. This document covers Zewar itself. The link to Sifr is in [sifr-link.md](sifr-link.md).

## Stages

1. **On-device app.** Pieces, photos, live rates, valuation and a JSON copy, all in the browser. No account.
2. **Accounts and sync (this version).** A Supabase project for Zewar: sign in with an email and password or Google, pieces and rates in Postgres, photos in a private storage bucket, the on-device pieces moved to the account from the Account page, each one cleared from the device once it's stored. The schema is in `supabase/migrations/`, and `npm test` checks its ownership rules in an in-memory Postgres (PGlite).
3. **Sifr link.** Edge functions that let a person connect Zewar to Sifr with a one-time code and share a read-only portfolio summary. See [sifr-link.md](sifr-link.md).
4. **Android.** A Capacitor wrapper like Sifr's, once the web app has settled.
5. **Investments (this version has stocks, ETFs and property).** Typed-in prices for any market, automatic ones for US stocks. All of them can count in the zakat estimate. Sending them to Sifr comes later. Zewar stays a record: no broker links, trading or advice.

## Data model

All money is whole fils and all weight whole milligrams.

| Field                             | Notes                                                                              |
| --------------------------------- | ---------------------------------------------------------------------------------- |
| `id`                              | UUID                                                                               |
| `name`, `type`                    | ring, necklace, chain, bangle, bracelet, earrings, pendant, set, coin, bar, other  |
| `metal`, `fineness`               | gold, silver, platinum or palladium; fineness per thousand (22K = 916, 925 silver) |
| `weight_mg`                       | Metal only, stones excluded. Required, above zero.                                 |
| `gross_weight_mg`                 | Optional, with stones. Not below the metal weight.                                 |
| `mint`, `serial`                  | Coins and bars: mint or brand, serial number                                       |
| `purchase_date`, `purchased_from` | Optional                                                                           |
| `price_paid`                      | Everything paid: metal, making charges or premium, VAT. Zero for a gift.           |
| `making_charges`                  | Optional part of `price_paid`                                                      |
| `stones_value`                    | Optional estimate, added to the value                                              |
| `condition`                       | new, excellent, good, worn, damaged                                                |
| `status`                          | owned, sold, gifted; `sold_date` and `sold_price` when sold                        |
| `notes`, `tags`                   | Free text                                                                          |
| photos                            | Up to 12 per piece, resized to 1600px JPEG                                         |

Investments are in two tables. `zewar_holdings` has one row per stock, ETF or property: name, ticker, market, currency, broker, its latest price, and what a property is kept for. `zewar_holding_entries` has one row per purchase, later cost, sale, dividend or rent payment: date, units, price or amount, fee, and the exchange rate that day. Profit is always worked out from the entries, never stored.

Rates: the live price of each metal (cached) and an optional rate for any metal and purity the person enters from their jeweller.

## Screens

- **Portfolio:** worth today, paid, gain, pieces; by metal and purity; sold pieces; the break-even price when one metal is held; today's rate board.
- **Pieces:** search, jewellery or coins and bars, owned/sold/given away, sort by date, value, gain, weight or name.
- **Piece:** photos, today's value and gain, every detail, edit and delete.
- **Add or edit a piece:** the fields above, with plain error messages next to each field.
- **Add many:** paste rows or pick a CSV, for pieces or for stock and ETF records (`src/bulk/`). Text that could mean two things, such as `12,5` or a ticker on two markets, is a problem to fix and never a guess. Nothing is saved while a row still has a problem; it's fixed there or left out by hand. The page checks with the same rules as the forms.
- **Rates:** the live rate per metal and purity and the person's own jeweller rates.
- **Account:** sign-in once a backend exists, and the JSON copy.

## Valuation

- Prices come from [xaus.com](https://xaus.com/api) (free, no key, open to browsers): fine gold in AED per gram and silver in the spot reply (120 requests a minute per address), platinum and palladium as the last daily close (20 a minute). Dollar prices convert at 3.6725 AED and 31.1035 g per troy ounce. They're fetched at most every 15 minutes and the last good prices are kept.
- When xaus.com fails, marks its price old or is missing a metal, [gold-api.com](https://gold-api.com/docs) (free, no key, open to browsers, 6 requests a second) covers all four metals in dollars per ounce. When both fail, the app shows the newer of the device's saved prices and the ones Supabase stores every half hour, and says they're the last known ones.
- Purity rate = fine-metal price x fineness / 1000, unless the person entered a rate for that metal and purity.
- Value = metal weight x purity rate + stones estimate. Gain = value - price paid.
- Break-even = (price paid - stones) / grams of fine metal: the price at which the metal covers its cost. Shown only when every priced piece is one metal.
- Sold pieces count only toward the realised result (sold price - price paid). Given-away pieces count toward nothing.

To change or add a source, `src/prices.ts` is the one place: every source sits behind the same `Spot` shape, and the server's half-hourly copy uses the same file. Rates a person enters keep working with no feed at all.

## Backend: its own Supabase project or Sifr's?

**Decision (Dec 14, 2026): a separate free Supabase project for Zewar, named `zewar`, in ap-south-1 like Sifr.**

|                | Own project                                                      | Share Sifr's project                                                                               |
| -------------- | ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Sign-in        | A separate Zewar account; Sifr links to it with a one-time code  | One account for both, no linking step                                                              |
| Risk to Sifr   | None. Zewar migrations can't break the live Sifr database        | Every Zewar migration runs on Sifr's live database                                                 |
| Storage        | Photos use Zewar's own 1 GB free storage                         | Photos eat into Sifr's 1 GB free storage                                                           |
| Standalone use | A Zewar-only user never appears in Sifr                          | Every Zewar user becomes a Sifr auth user, and Sifr's account deletion has to clear Zewar data too |
| Link to Sifr   | Needs a token exchange and two edge functions                    | Sifr reads Zewar tables directly through row level security                                        |
| Cost           | Free, but it uses the second active project the free plan allows | Free, no new project                                                                               |

Sharing is simpler to build but ties a new product to a live one. The link via one-time code is a small, well-understood piece of work, and it is also what "link my Zewar account" means to a person.

Today the Supabase organisation has one active project (Sifr's) and three paused ones, so a Zewar project fits in the free plan's two active projects.
