# Zewar plan

Zewar is the detailed gold and jewellery record in the Silsila Labs family. Sifr is the budget app; it can show a Zewar portfolio in its net worth, or hold simple gold entries of its own for people who don't use Zewar. This document covers Zewar itself. The link to Sifr is in [sifr-link.md](sifr-link.md).

## Stages

1. **On-device app (this version).** Pieces, photos, live rates, valuation and a JSON copy, all in the browser. No account.
2. **Accounts and sync.** A Supabase project for Zewar: sign in by email link, pieces and rates in Postgres, photos in a private storage bucket, the on-device pieces uploaded on first sign-in. The schema is in `supabase/migrations/`, and `npm test` checks its ownership rules in an in-memory Postgres (PGlite).
3. **Sifr link.** Edge functions that let a person connect Zewar to Sifr with a one-time code and share a read-only portfolio summary. See [sifr-link.md](sifr-link.md).
4. **Android.** A Capacitor wrapper like Sifr's, once the web app has settled.

## Data model

All money is whole fils and all weight whole milligrams.

| Field                             | Notes                                                                             |
| --------------------------------- | --------------------------------------------------------------------------------- |
| `id`                              | UUID                                                                              |
| `name`, `type`                    | ring, necklace, chain, bangle, bracelet, earrings, pendant, set, coin, bar, other |
| `karat`                           | 24, 22, 21, 18, 14 or 9                                                           |
| `gold_weight_mg`                  | Gold only, stones excluded. Required, above zero.                                 |
| `gross_weight_mg`                 | Optional, with stones. Not below the gold weight.                                 |
| `purchase_date`, `purchased_from` | Optional                                                                          |
| `price_paid`                      | Everything paid: gold, making charges, VAT. Zero for a gift.                      |
| `making_charges`                  | Optional part of `price_paid`                                                     |
| `stones_value`                    | Optional estimate, added to the value                                             |
| `condition`                       | new, excellent, good, worn, damaged                                               |
| `status`                          | owned, sold, gifted; `sold_date` and `sold_price` when sold                       |
| `notes`, `tags`                   | Free text                                                                         |
| photos                            | Up to 12 per piece, resized to 1600px JPEG                                        |

Rates: the live spot price (cached) and an optional per-karat rate the person enters from their jeweller.

## Screens

- **Portfolio:** worth today, paid, gain, fine gold, pieces; by karat; sold pieces; the break-even gold price; today's rate board.
- **Pieces:** search, owned/sold/given away, sort by date, value, gain, weight or name.
- **Piece:** photos, today's value and gain, every detail, edit and delete.
- **Add or edit a piece:** the fields above, with plain error messages next to each field.
- **Rates:** the live rate per karat and the person's own jeweller rates.
- **Account:** sign-in once a backend exists, and the JSON copy.

## Valuation

- Spot is the price of fine gold in AED per gram from [xaus.com](https://xaus.com/api) (free, no key, open to browsers, 120 requests a minute per address). It's fetched at most every 15 minutes and the last good price is kept.
- Karat rate = spot x purity (24K 0.999, 22K 0.916, 21K 0.875, 18K 0.750, 14K 0.585, 9K 0.375), unless the person entered a rate for that karat.
- Value = gold weight x karat rate + stones estimate. Gain = value - price paid.
- Break-even = (price paid - stones) / grams of fine gold: the spot price at which the gold covers its cost.
- Sold pieces count only toward the realised result (sold price - price paid). Given-away pieces count toward nothing.

If xaus.com goes away, `src/prices.ts` is the one place to change. A second source can sit behind the same `Spot` shape. Rates a person enters keep working with no feed at all.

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
