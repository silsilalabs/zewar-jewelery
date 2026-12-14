# Silsila Labs App Template

A small React, TypeScript, and Vite starter for a new Silsila Labs product. It boots without an account, server, database, or secrets, and connects to Supabase, the standard Silsila Labs backend, when you add two environment variables. It is not a rewrite of Qadr or Sabr.

## Start a product

1. Select **Use this template** in GitHub and choose the new repository name and visibility. Template copies are independent repositories, not a way to get future starter changes automatically.
2. Install Node 24 (see `.nvmrc`), then run:

   ```sh
   npm ci
   npm run dev
   ```

3. Replace the placeholder name in `src/product.ts`, `index.html`, and `package.json`. Replace the example pages and choose the app's theme and icon. Do not start with a real personal dataset or secrets.
4. If the product needs accounts or sync, follow `docs/backend.md` to connect a Supabase project. Otherwise leave the variables unset.
5. Run `npm run check` before pushing. CI runs the same formatting check, tests, typecheck, and production build. Use `npm run preview` to smoke-test the built site.

## What is here

- `/#/`: public landing. Use it to explain the product and link to the app or signed releases.
- `/#/app`: public starter workspace with a generic empty state. No sync or telemetry.
- `/#/account`: email magic-link sign-in through Supabase, or a "no backend connected" note when Supabase isn't configured.
- `src/backend.ts`, `src/supabase.ts`: checked Supabase settings and a lazily loaded client. See `docs/backend.md` for project setup, Vercel environment variables, and row level security.
- `src/settings.ts`: simple route and theme decisions, tested independently.
- `src/styles.css`: narrow-screen layout, focus states, system theme fallback, and shared Silsila semantic color hooks.
- `docs/platforms.md`: choose an Android path and review release safeguards before publishing.

The hash route works on static hosts without server-side rewrites. For a public marketing site that needs independently indexed pages or SSR, adopt a router/framework and configure the host rather than extending the hash router.

## Design and AI handoff

Use [Silsila Labs UI](https://github.com/silsilalabs/ui) as the source of truth for shared tokens, brand assets, and design rules. Product workflows stay in the product repository. This starter uses UI’s neutral theme; choose an approved brand in `src/product.ts` for a new product.

This template boots with a generated, versioned CSS snapshot of the shared UI. That means contributors and CI do not need GitHub credentials just to build the starter. Do not hand-edit `src/silsila-tokens.css`. To upgrade the shared theme deliberately, check out the desired release of the UI repo locally and run:

```sh
npm run sync:ui -- ../ui
npm run check
```

Review and commit the snapshot change in its own PR. The first line records the upstream version and CSS content hash. Template copies do not receive updates automatically.

If the UI package later has an authenticated package distribution that all consumers and CI can reach, pin that package version instead, import `@silsilalabs/ui/tokens.css`, and remove the snapshot and its sync script/test. Don’t use both sources at once.

See [AGENTS.md](AGENTS.md) for the lookup order and scope boundaries.
