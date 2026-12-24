# Zewar

Zewar is a Silsila Labs app for keeping a detailed record of your gold, silver, platinum and palladium, as jewellery or as coins and bars, and seeing what it is worth today against what you paid. It can also feed a summary into Sifr, the Silsila Labs budget app, so your metals show in your net worth there. See [docs/sifr-link.md](docs/sifr-link.md).

Zewar needs an account. People sign in with an email and password or with Google, and their pieces and photos are kept in their account in Supabase. Signed out, every address shows the sign-in screen, which also offers **Explore the demo**: a sample collection (gold in several karats, silver, platinum, coins and bars, with illustrations) held in memory, so nothing is saved and no account is needed. It lasts until the tab is closed or reloaded, and `src/demo.ts` holds its pieces. Signed in, the app follows Sifr's layout: a sidebar with the account and settings pinned at the bottom on wide screens, and a bottom bar with a More sheet on phones. Pieces left in a browser by the earliest on-device version can be moved into the account from the Account page. The plan is in [docs/plan.md](docs/plan.md).

## What it does

- **Pieces:** name, type, metal (gold, silver, platinum, palladium), purity (gold by karat, the others by fineness such as 925 sterling or 950 platinum), metal weight and total weight, purchase date and shop, total paid, making charges, an estimate for stones, condition, status (owned, sold, given away), tags, notes and up to 12 photos.
- **Coins and bars:** a coin or bar is a piece too, with its mint or brand and serial number. The premium over metal value takes the place of making charges.
- **Portfolio:** what everything is worth today, what you paid, the gain or loss, a breakdown by metal and purity, sold pieces against their cost, and, when you hold one metal, the fine-metal price at which your collection covers what you paid.
- **Rates:** the live price in AED per gram for each metal and purity. You can enter the rate your jeweller quotes for any of them and Zewar uses it in place of the live price.
- **Zakat:** an estimate of zakat on your gold and silver at today's prices, against the gold (85 g) or silver (595 g) nisab, with worn jewellery counted or left out as you choose. It's arithmetic, not a ruling.
- **Your records:** download a JSON copy of every piece (without photos) and add pieces back from one.

## Run it

Install Node 24 (see `.nvmrc`; Node 22.12+ also works), then:

```sh
npm ci
npm run dev
```

Open the address Vite prints and go to **Portfolio**. `npm run check` runs formatting, tests, the typecheck and a production build. CI runs that too, along with sign-in tests against a throwaway Supabase; see [docs/backend.md](docs/backend.md#sign-in-tests) to run them.

## How values are worked out

- Live prices come from [xaus.com](https://xaus.com/api): free, no key, and callable from the browser. Gold is the mid-market spot price in AED per gram. Silver comes in the same reply in US dollars per ounce. Platinum and palladium are the last daily close in US dollars per ounce. Dollar prices convert at the dirham peg (3.6725) and 31.1035 grams to the troy ounce. Prices are fetched at most every 15 minutes and kept on the device so the app still shows the last known prices offline.
- If xaus.com fails, [gold-api.com](https://gold-api.com/docs) (also free, no key) takes over or fills in the missing metals. If both fail, the app shows the last known prices: the device's own, or the copy the server saves every half hour ([docs/backend.md](docs/backend.md#stored-metal-prices)), whichever is newer.
- A purity's rate is the fine-metal price times its fineness: 22K gold is 0.916, sterling silver 0.925, and so on. A rate you enter replaces this.
- A piece's value is its metal weight times its purity's rate, plus your stones estimate. Gain is value minus everything paid, so making charges and VAT count against it, as they do when you sell.
- Money is stored in fils and weights in milligrams, both whole numbers, the same as Sifr.

Spot is not what a shop pays you. Jewellers in Dubai buy back a little under their board rate, and don't refund making charges. Use your jeweller's rates on the Rates page for a selling estimate.

## Project layout

- `brand/brand.config.json` and `brand/theme.css`: Zewar's identity and domain tokens (`--zw-gain`, `--zw-loss`, `--zw-rate-bg`) and dark backgrounds, layered over `@silsilalabs/ui` (`data-brand="zewar"`).
- `brand/logo/`: the Zewar Signet mark from the brand kit: the full-colour tile, a one-ink outline, and light and dark wordmark lockups.
- `index.html`: loads the browser and phone icons from `@silsilalabs/ui/icons/zewar/`.
- `src/metals.ts`: metals, purities, valuation and the portfolio totals. Pure, tested in `test/metals.test.mjs`.
- `src/zakat.ts`: the zakat estimate. Tested in `test/zakat.test.mjs`.
- `src/prices.ts`: reads the live and stored prices. `supabase/functions/prices` uses it to store them. Tested in `test/prices.test.mjs`.
- `src/pieces.ts`, `src/store.ts`: piece checks and the old on-device store, kept only to move its pieces into an account.
- `src/cloudStore.ts`, `src/cloudRows.ts`, `src/moveToAccount.ts`: the synced store used when someone is signed in, and the move of on-device pieces into it.
- `src/pages/`: the screens, built with `@silsilalabs/ui` components and wrappers such as `PieceCard` in `src/ui.tsx`.
- `.github/dependabot.yml`: checks for `@silsilalabs/*` package updates weekly.

See [AGENTS.md](AGENTS.md) for contribution rules.
