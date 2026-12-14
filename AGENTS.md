# Zewar contributor guidance

- Zewar started from `silsilalabs/app-template`. Use [silsilalabs/ui](https://github.com/silsilalabs/ui) for shared typography, colours, spacing and accessibility guidance. Don't hand-edit `src/silsila-tokens.css`.
- The name and colours come from `brand/brand.config.json` and `brand/theme.css`. Don't write the app's name or a hex colour into components; use `product` from `src/product.ts` and the `--sl-*` / `--zw-*` variables.
- A `.panel` has no padding. Its children are `.panel-heading`, `.panel-body`, `.panel-bleed` or `.panel-footer`.
- Money is whole fils and weight whole milligrams. Purity is fineness in parts per thousand. Keep valuation in `src/metals.ts` as pure, tested functions, and keep its purities in step with `zewar_is_purity` in the pieces migration.
- No personal data in code, tests, fixtures, screenshots or docs. Use made-up pieces and prices.
- Supabase is the standard backend (`docs/backend.md`). Every table needs row level security with owner policies, kept as migrations in `supabase/migrations/`. Only the publishable key goes in `VITE_` variables.
- `npm ci` then `npm run check` before opening a PR. Check new UI at phone and desktop widths, in both themes, with the keyboard.
- No AI-assistant attribution in commits or PRs.
