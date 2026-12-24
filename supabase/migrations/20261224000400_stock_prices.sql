-- Automatic prices for US stocks and ETFs, from Twelve Data. Its free plan is for one
-- person's own use, so each person adds their own key. supabase/functions/stock-prices
-- saves the key, asks for prices with it and writes them to that person's holdings.

alter table public.zewar_holdings
  add column price_source text not null default 'typed'
    check (price_source in ('typed', 'twelvedata')),
  -- When a price was last asked for, whether or not one came back. Only the function sets it.
  add column price_checked_at timestamptz;

-- A new ticker hasn't been asked about yet.
create function public.zewar_recheck_price() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (new.ticker, new.market) is distinct from (old.ticker, old.market) then
    new.price_checked_at := null;
  end if;
  return new;
end;
$$;
create trigger zewar_holdings_recheck before update on public.zewar_holdings
  for each row execute function public.zewar_recheck_price();

create table public.zewar_price_keys (
  user_id uuid primary key references auth.users (id) on delete cascade,
  twelve_data_key text not null check (char_length(twelve_data_key) between 8 and 200),
  created_at timestamptz not null default now(),
  -- Prices asked for lately, so all of a person's open pages share one limit.
  requests integer not null default 0,
  requested_at timestamptz not null default now()
);

alter table public.zewar_price_keys enable row level security;
revoke all on public.zewar_price_keys from anon, authenticated;
-- People can see that they have a key and take it away. Nobody can read one back.
grant select (user_id, created_at), delete on public.zewar_price_keys to authenticated;
grant select, insert, update, delete on public.zewar_price_keys to service_role;
grant select, update on public.zewar_holdings to service_role;
grant select on public.zewar_holding_entries to service_role;
create policy "Owners see they have a key" on public.zewar_price_keys
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Owners remove their key" on public.zewar_price_keys
  for delete to authenticated using ((select auth.uid()) = user_id);

-- Takes up to `wanted` requests from a person's limit for a minute, and says how many it
-- got. The count starts again a minute after the last ones taken. The row stays locked
-- while this runs, so two pages asking at once can't both take the same ones.
create function public.zewar_take_price_requests(person uuid, wanted integer, per_minute integer)
returns integer
language plpgsql set search_path = '' as $$
declare
  used integer;
  taken integer;
begin
  select case when requested_at > now() - interval '1 minute' then requests else 0 end
    into used from public.zewar_price_keys where user_id = person for update;
  if not found then
    return 0;
  end if;
  taken := greatest(0, least(wanted, per_minute - used));
  if taken > 0 then
    update public.zewar_price_keys
      set requests = used + taken, requested_at = now() where user_id = person;
  end if;
  return taken;
end;
$$;
revoke all on function public.zewar_take_price_requests from public, anon, authenticated;
grant execute on function public.zewar_take_price_requests to service_role;
