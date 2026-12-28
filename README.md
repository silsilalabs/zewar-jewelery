# Zewar

Zewar is a Silsila Labs app for keeping a record of what you own as an investment: gold, silver, platinum and palladium, as jewellery or as coins and bars, stocks, ETFs and property. It shows what everything is worth today against what you paid. It is a record only: it never connects to a broker or places a trade. It can also feed a summary into Sifr, the Silsila Labs budget app, so your metals show in your net worth there. See [docs/sifr-link.md](docs/sifr-link.md).

Zewar needs an account. People sign in with an email and password or with Google, and their pieces and photos are kept in their account in Supabase. Signed out, every address shows the sign-in screen, which also offers **Explore the demo**: a sample collection (gold in several karats, silver, platinum, coins and bars, with illustrations) held in memory, so nothing is saved and no account is needed. It lasts until the tab is closed or reloaded, and `src/demo.ts` holds its pieces. Signed in, the app follows Sifr's layout: a sidebar with the account and settings pinned at the bottom on wide screens, and a bottom bar with a More sheet on phones. Pieces left in a browser by the earliest on-device version can be moved into the account from the Account page. The plan is in [docs/plan.md](docs/plan.md).

## What it does

- **Pieces:** name, type, metal (gold, silver, platinum, palladium), purity (gold by karat, the others by fineness such as 925 sterling or 950 platinum), metal weight and total weight, purchase date and shop, total paid, making charges, an estimate for stones, condition, status (owned, sold, given away), tags, notes and up to 12 photos.
- **Coins and bars:** a coin or bar is a piece too, with its mint or brand and serial number. The premium over metal value takes the place of making charges.
- **Investments:** stocks and ETFs on any market, found by name or ticker or typed in yourself, with every purchase, sale, fee and dividend, and the profit they add up to. You enter prices yourself. With your own free Twelve Data key, US ones update on their own.
- **Property:** what you paid, buying costs, money put in since, rent, and your own estimate of what it's worth.
- **Adding many at once:** paste rows from a spreadsheet, or pick a CSV file, for pieces or for stock and ETF purchases, sales and dividends. Columns are matched by their headings, and every row is shown with anything wrong, filled in or already recorded before you save.
- **Portfolio:** what everything is worth today, what you paid, the gain or loss, a breakdown by metal and purity, sold pieces against their cost, and, when you hold one metal, the fine-metal price at which your collection covers what you paid.
- **Rates:** the live price in AED per gram for each metal and purity. You can enter the rate your jeweller quotes for any of them and Zewar uses it in place of the live price.
- **Zakat:** an estimate at today's prices on any mix you tick of worn jewellery, coins, bars and savings, stocks and ETFs, and property, against the gold (85 g) or silver (595 g) nisab. It's arithmetic, not a ruling.
- **Your records:** download a JSON copy of every piece (without photos) and investment, and add them back from one.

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

### Investments

- All units of a holding share one average cost, fees included. Total profit is the gain on what's still held, plus the gain on sales, plus dividends after tax.
- Totals are in dirhams. Dollars convert at the peg. For any other currency you type the exchange rate, for each entry and for today, so profit includes the currency's own rise or fall.
- Bonus shares, and the extra shares from a split, are a purchase at a price of 0.
- US prices come from [Twelve Data](https://twelvedata.com/docs) with each person's own key, because its free plan is for one person's own use. See [docs/backend.md](docs/backend.md#automatic-us-prices).
- A property is one unit priced at your own estimate. What's still owed on it isn't recorded.
- In the zakat estimate, shares count at their full value or, for long-term ones, at [25% of it](https://nzf.org.uk/knowledge/zakat-on-share-investments-determining-a-proxy-for-calculation/). Only [property meant for resale](https://nzf.org.uk/knowledge/zakat-on-property/) counts.
- Investments aren't sent to Sifr yet.

## Project layout

- `brand/brand.config.json` and `brand/theme.css`: Zewar's identity and domain tokens (`--zw-gain`, `--zw-loss`) and dark backgrounds, layered over `@silsilalabs/ui` (`data-brand="zewar"`).
- `brand/logo/`: the Zewar Signet mark from the brand kit: the full-colour tile, a one-ink outline, and light and dark wordmark lockups.
- `index.html`: loads the browser and phone icons from `@silsilalabs/ui/icons/zewar/`.
- `src/metals.ts`: metals, purities, valuation and the portfolio totals. Pure, tested in `test/metals.test.mjs`.
- `src/holdings.ts`: investments, their average cost and profit. Pure, tested in `test/holdings.test.mjs`. `src/cloudHoldings.ts` keeps them in the account.
- `src/stocks/`: the list searched when adding a stock or ETF, and the search, tested in `test/stocks.test.mjs`. UAE companies are kept by hand in `known.ts`. `us.json` and `world.json` come from [FinanceDatabase](https://github.com/JerBouma/FinanceDatabase) (open source, MIT licence, in `src/stocks/LICENSE`). Run `node scripts/stocks.mjs` to update them.
- `src/stockPrices.ts`: reads Twelve Data's prices, used by `supabase/functions/stock-prices`. Tested in `test/stockPrices.test.mjs`.
- `src/zakat.ts`: the zakat estimate. Tested in `test/zakat.test.mjs`.
- `src/prices.ts`: reads the live and stored prices. `supabase/functions/prices` uses it to store them. Tested in `test/prices.test.mjs`.
- `src/pieces.ts`, `src/store.ts`: piece checks and the old on-device store, kept only to move its pieces into an account.
- `src/cloudStore.ts`, `src/cloudRows.ts`, `src/moveToAccount.ts`: the synced store used when someone is signed in, and the move of on-device pieces into it.
- `src/pages/`: the screens, built with `@silsilalabs/ui` components and wrappers such as `PieceCard` in `src/ui.tsx`.
- `.github/dependabot.yml`: checks for `@silsilalabs/*` package updates weekly.

See [AGENTS.md](AGENTS.md) for contribution rules.
