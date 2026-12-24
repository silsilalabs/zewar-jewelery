# Zewar contributor guidance

- Zewar consumes `@silsilalabs/ui` from [silsilalabs/ui](https://github.com/silsilalabs/ui) for shared tokens, typography, colours, spacing, messages, and React components. Import `@silsilalabs/ui/styles.css` before `brand/theme.css` and `src/styles.css` and wrap the app in `<ThemeProvider brand="zewar">`.
- The name comes from `brand/brand.config.json` and Zewar-only domain tokens (`--zw-gain`, `--zw-loss`) and dark backgrounds live in `brand/theme.css` built on shared `--sl-*` roles. Don't write the app's name or a hex colour into components; use `product` from `src/product.ts` and the `--sl-*` / `--zw-*` variables.
- Extend library components by wrapping them (for example `PieceCard` in `src/ui.tsx` wrapping `Card`) or using named slots rather than copying library source.
- A `Panel` (`.panel`) has no padding. Its children are `PanelHeading`, `PanelBody`, `PanelInset`, `PanelBleed`, or `PanelFooter`.
- Money is whole fils and weight whole milligrams. Purity is fineness in parts per thousand. Keep valuation in `src/metals.ts` as pure, tested functions, and keep its purities in step with `zewar_is_purity` in the pieces migration.
- Investments (`src/holdings.ts`) are whole numbers too: units in hundred-millionths, prices, amounts, fees and exchange rates in millionths. Zewar only records them: no broker links, trading or advice.
- No personal data in code, tests, fixtures, screenshots or docs. Use made-up pieces and prices.
- Supabase is the standard backend (`docs/backend.md`). Every table needs row level security with owner policies, kept as migrations in `supabase/migrations/`. Only the publishable key goes in `VITE_` variables.
- `npm ci` then `npm run check` before opening a PR. Check new UI at phone and desktop widths, in both themes, with the keyboard.
- No AI-assistant attribution in commits or PRs.
