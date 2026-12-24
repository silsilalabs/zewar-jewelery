-- The last known price of each metal, for when no live source answers. The `prices` edge
-- function writes it every half hour; anyone, signed in or not, may read it.
create table public.zewar_metal_prices (
  metal text primary key check (metal in ('gold', 'silver', 'platinum', 'palladium')),
  fils_per_gram integer not null check (fils_per_gram > 0),
  -- When the source says the price was set, and when Zewar fetched it.
  as_of timestamptz not null,
  fetched_at timestamptz not null,
  source text not null check (char_length(source) between 1 and 100)
);

alter table public.zewar_metal_prices enable row level security;
revoke all on public.zewar_metal_prices from anon, authenticated;
grant select on public.zewar_metal_prices to anon, authenticated;
grant select, insert, update on public.zewar_metal_prices to service_role;
create policy "Anyone reads the metal prices" on public.zewar_metal_prices
  for select to anon, authenticated using (true);

-- Calls the edge function at the address in the Vault secret `zewar_prices_url`. Without
-- that secret it does nothing, so a local or test database never calls the live project.
-- Set it once per project (docs/backend.md).
create function public.zewar_refresh_prices() returns void
language plpgsql volatile security definer set search_path = '' as $$
declare
  address text;
begin
  select decrypted_secret into address from vault.decrypted_secrets
    where name = 'zewar_prices_url';
  if address is not null then
    perform net.http_post(url := address, timeout_milliseconds := 30000);
  end if;
end;
$$;
revoke execute on function public.zewar_refresh_prices() from public, anon, authenticated;

-- The in-memory Postgres in test/ has neither extension, so it skips the schedule.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron')
    and exists (select 1 from pg_available_extensions where name = 'pg_net') then
    create extension if not exists pg_net;
    create extension if not exists pg_cron;
    perform cron.schedule(
      'zewar-refresh-prices', '*/30 * * * *', 'select public.zewar_refresh_prices()'
    );
  end if;
end;
$$;
