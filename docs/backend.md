# Backend: Supabase

Silsila Labs products use [Supabase](https://supabase.com) as their standard backend: Postgres, auth, storage, and edge functions, all open source. Start on the free tier and move to Pro once real users depend on the app. Sites deploy on Vercel.

Zewar needs its Supabase backend: people sign in, and their pieces live in their account. With no Supabase variables set (a local copy, say), the app still builds, but nobody can sign in and nothing can be saved.

## What the starter includes

- `src/backend.ts`: reads and checks the Supabase settings. A half-set config, a non-https URL, or a secret key fails the app at startup rather than leaking or half-working. Tested in `test/backend.test.mjs`.
- `src/supabase.ts`: `getSupabase()` returns a shared client, or `null` with no backend. The SDK loads in its own chunk only when a backend is configured.
- `src/session.ts`: `useSession()`, who is signed in. `src/Account.tsx`: the signed-out screen and the `#/account` page.
- `src/SignIn.tsx`: email and password sign-in, sign-up and password reset, the same as Sifr, plus Google. The Google button shows straight away and only goes when the project's public `/auth/v1/settings` says Google is off.

The workspace stays public. To make a route signed-in only, check `useSession()` and send signed-out visitors to `#/account`. Remember that hiding a page is not access control: protect the data with row level security.

## Set up a project

1. Create a project in the [Supabase dashboard](https://supabase.com/dashboard). Pick the region closest to your users.
2. In **Project Settings > API Keys**, copy the project URL and the **publishable** key (`sb_publishable_...`). Older projects may only show the legacy `anon` key; it works the same way.
3. Copy `.env.example` to `.env.local` and fill in both values. `.env.local` is ignored by git. Restart `npm run dev`.
4. In **Authentication > URL Configuration**, set the **Site URL** to the production address and add every address that may receive an emailed link to **Redirect URLs**:
   - `http://localhost:5173/**` for local development
   - `https://<your-domain>/**` for production
   - `https://*-<vercel-team-slug>.vercel.app/**` for Vercel preview deployments
5. For Google sign-in, turn on **Authentication > Sign In / Providers > Google** with an OAuth client ID and secret from Google Cloud. In that Google client, add `https://<project-ref>.supabase.co/auth/v1/callback` to **Authorized redirect URIs**. The Redirect URLs above also cover where Google sends people back.
6. Under **Authentication > Sign In / Providers > Email**, keep **Confirm email** on and set the minimum password length to 8.
7. Set up custom SMTP under **Authentication > Emails**. Creating an account and resetting a password both send an email, and Supabase's default sender only delivers to members of the project's own team, a few an hour. Until SMTP is set up, nobody else can finish signing up with a password.

Never put the `service_role` key or a secret key (`sb_secret_...`) in a `VITE_` variable, in this repository, or in the browser. Anything prefixed `VITE_` is shipped to every visitor. Server-only work belongs in an edge function or a server, with its secrets in that environment.

## Vercel

Add the two variables in **Vercel > Project > Settings > Environment Variables**:

| Name                            | Value                               | Environments                     |
| ------------------------------- | ----------------------------------- | -------------------------------- |
| `VITE_SUPABASE_URL`             | `https://<project-ref>.supabase.co` | Production, Preview, Development |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | `sb_publishable_...`                | Production, Preview, Development |

Vite reads them at build time, so redeploy after changing them. If previews should not touch production data, point Preview at a separate Supabase project (or a Supabase branch) instead. `vercel env pull .env.local` copies the Development values to your machine.

## Tables and row level security

Every table the browser can reach must have row level security (RLS) turned on, with policies that limit rows to their owner. The publishable key is public: RLS is what keeps one user's data away from another.

Keep schema changes as migrations in this repository with the [Supabase CLI](https://supabase.com/docs/guides/local-development):

```sh
npx supabase init                 # once: creates supabase/
npx supabase login
npx supabase link --project-ref <project-ref>
npx supabase migration new create_notes
# edit supabase/migrations/<timestamp>_create_notes.sql, then:
npx supabase db push
```

A starting pattern for user-owned rows:

```sql
create table public.notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  body text not null,
  created_at timestamptz not null default now()
);

alter table public.notes enable row level security;

create policy "Owners read their notes" on public.notes
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Owners add their notes" on public.notes
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Owners change their notes" on public.notes
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Owners delete their notes" on public.notes
  for delete to authenticated using ((select auth.uid()) = user_id);

create index on public.notes (user_id);
```

Check the dashboard's **Advisors** after each migration. For typed queries, generate types with `npx supabase gen types typescript --linked > src/database.types.ts` and pass them to `createClient<Database>()`.

For local development without the cloud project, `npx supabase start` runs the stack in Docker and prints a local URL (`http://127.0.0.1:54321`) and key for `.env.local`.

## What a device keeps

So the next visit opens on the portfolio rather than a spinner, the browser keeps the last pieces and investments the account gave (`src/savedCopy.ts`, in local storage) and the small pictures in the Pieces list (`src/savedThumbs.ts`, in cache storage). They show until the account answers. Only the portfolio and the two lists use them: pages that change a record wait for the account, so an old copy can't overwrite a newer change. Signing out deletes them all.

Each photo has a small copy beside it in the `piece-photos` bucket, `<photo id>-thumb.jpg`, which lists download instead of the full photo. A photo saved before these existed gets one the first time it's listed.

## Stored metal prices

`zewar_metal_prices` holds one row per metal: its last known price, shown when no live source answers. `supabase/functions/prices` fills it, and the database calls that function every half hour (`zewar-refresh-prices` in `cron.job`). To turn it on for a project:

1. `npx supabase db push` applies the migration, which also adds the schedule.
2. `npx supabase functions deploy prices` puts the function live.
3. Tell the schedule where the function is, once, in the SQL editor. Until then it does nothing, so test databases never call the live project:

   ```sql
   select vault.create_secret('https://<project-ref>.supabase.co/functions/v1/prices', 'zewar_prices_url');
   select public.zewar_refresh_prices(); -- fetch now rather than at the next half hour
   ```

Check it with `select * from zewar_metal_prices`; `fetched_at` should never be much over 30 minutes old while a source is up.

## Automatic US prices

`supabase/functions/stock-prices` fills in the price of a person's US stocks and ETFs from Twelve Data, with the key they add in Settings. It also gives the latest price of a US stock while it's being added. Twelve Data's free plan is for one person's own use, so there is no shared key. Keys are in `zewar_price_keys`, which only the function can read. A person's requests share one limit of 8 tickers a minute, however many pages are open, and refreshes skip any asked about in the last 15 minutes, to stay inside the free plan's 8 requests a minute and 800 a day.

To turn it on for a project, run `npx supabase db push`, then `npx supabase functions deploy stock-prices`. The function also uses `src/stockPrices.ts`, `src/holdings.ts`, `src/holdingRows.ts` and `src/metals.ts`, so deploy it again after changing any of them.

## Sign-in tests

`e2e/` runs the built app in a browser, at desktop and phone sizes, against a real Supabase: creating an account, confirming it by email, passwords and resets, saved pieces and photos, and one person being kept out of another's data. It also checks which prices show when the live sources fail. The database is a throwaway one in Docker, built from `supabase/migrations/`, so it costs nothing, needs no keys and never touches the live project. The tests refuse to run against any address that isn't this machine. CI runs them on every pull request.

To run them yourself, start Docker, then:

```sh
npx playwright install chromium   # once
npm run supabase:start
npm run test:e2e
npm run supabase:stop             # deletes the test data
```

After changing a migration, run `npm run supabase -- db reset` before testing again.

Signing in at Google, the live project's own settings (such as its redirect URLs and email sender) and the server functions aren't covered.

## Native apps

A Capacitor wrapper can keep this client. Add the app's deep-link scheme to the Supabase redirect URLs and handle the link in the app. An Expo/React Native app uses `@supabase/supabase-js` with its own storage adapter; see Supabase's React Native guide.
