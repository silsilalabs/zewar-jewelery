# Silsila Labs starter guidance

- Use [silsilalabs/ui](https://github.com/silsilalabs/ui) for shared typography, brand assets, colors, spacing, and accessibility guidance. For an existing product, check the installed/pinned UI version and look at the app's actual behavior before replacing patterns. Use the approved Penpot file only if a project supplies it and you can reach it; don't invent a layout or treat an old mockup as a requirement.
- Keep product-specific workflows and permissions here. Prefer semantic variables to direct colors. Use neutral or synthetic examples in tests. Do not hand-edit the generated token snapshot.
- The example workspace is public. Do not add tracking, background permissions, or network calls unless the feature calls for them.
- Supabase is the standard backend (`docs/backend.md`). Use `getSupabase()` from `src/supabase.ts` rather than creating another client, and handle its `null` (no backend) case. Every table the browser can reach needs row level security with owner policies, kept as migrations in `supabase/migrations/`. Only the publishable/anon key may appear in `VITE_` variables; never a secret or `service_role` key.
- `npm ci` then `npm run check` before opening a PR. Smoke-test the built app at a narrow phone width and desktop, in both themes, including keyboard navigation.
- Never commit signing material, auth credentials, app-user datasets, or production service secrets. Before release read `docs/platforms.md`.

## Screen references

Use the [Qadr and Sabr reference library](https://github.com/silsilalabs/ui/blob/main/docs/references/README.md) for examples of approved shared patterns. Keep their app-specific flows out of a new starter. The private UI repo requires access.
