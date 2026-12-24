-- Investments other than metals: stocks and ETFs for now. A holding is one thing a person
-- owns; its entries are what they bought, sold and were paid. The app works out units, cost
-- and profit from the entries (src/holdings.ts).
-- Everything is a whole number: units in hundred-millionths, and prices, amounts, fees and
-- exchange rates in millionths. The upper limit is the largest whole number a browser holds
-- exactly.

create domain public.zewar_whole as bigint
  check (value between 0 and 9007199254740991);

create table public.zewar_holdings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('stock', 'etf')),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  ticker text not null default '' check (char_length(ticker) <= 20),
  market text not null default 'other' check (market in ('us', 'uae', 'other')),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  broker text not null default '' check (char_length(broker) <= 120),
  -- The latest price of one unit, in the holding's currency, and when it was entered.
  price_e6 public.zewar_whole,
  price_at timestamptz,
  -- Dirhams for one unit of the currency today.
  rate_e6 public.zewar_whole not null check (rate_e6 > 0),
  notes text not null default '' check (char_length(notes) <= 4000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint zewar_holdings_price_dated check ((price_e6 is null) = (price_at is null)),
  -- Lets an entry's foreign key insist on the same owner.
  unique (id, user_id)
);

create index zewar_holdings_user_id_idx on public.zewar_holdings (user_id);

create table public.zewar_holding_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  holding_id uuid not null,
  type text not null check (type in ('buy', 'sell', 'dividend')),
  entry_date date not null,
  -- Buys and sales: how many units, and the price of one.
  units_e8 public.zewar_whole check (units_e8 > 0),
  price_e6 public.zewar_whole,
  -- Dividends: the whole payment.
  amount_e6 public.zewar_whole,
  -- Fees, or tax taken off a dividend.
  fee_e6 public.zewar_whole not null default 0,
  -- Dirhams for one unit of the holding's currency on that day.
  rate_e6 public.zewar_whole not null check (rate_e6 > 0),
  created_at timestamptz not null default now(),
  constraint zewar_holding_entries_owner foreign key (holding_id, user_id)
    references public.zewar_holdings (id, user_id) on delete cascade,
  constraint zewar_holding_entries_fields check (
    case when type = 'dividend'
      then amount_e6 is not null and units_e8 is null and price_e6 is null
      else amount_e6 is null and units_e8 is not null and price_e6 is not null
    end
  )
);

create index zewar_holding_entries_holding_idx
  on public.zewar_holding_entries (holding_id, user_id);
create index zewar_holding_entries_user_id_idx on public.zewar_holding_entries (user_id);

create trigger zewar_holdings_touch before update on public.zewar_holdings
  for each row execute function public.zewar_touch_updated_at();

alter table public.zewar_holdings enable row level security;
alter table public.zewar_holding_entries enable row level security;

create policy "Owners read their holdings" on public.zewar_holdings
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Owners add their holdings" on public.zewar_holdings
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Owners change their holdings" on public.zewar_holdings
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Owners delete their holdings" on public.zewar_holdings
  for delete to authenticated using ((select auth.uid()) = user_id);

create policy "Owners read their entries" on public.zewar_holding_entries
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Owners add their entries" on public.zewar_holding_entries
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Owners change their entries" on public.zewar_holding_entries
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Owners delete their entries" on public.zewar_holding_entries
  for delete to authenticated using ((select auth.uid()) = user_id);

revoke all on public.zewar_holdings, public.zewar_holding_entries from anon;
