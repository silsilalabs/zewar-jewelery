-- Zewar stage 2: pieces, photos and jeweller rates, each row owned by one person.
-- Money is whole fils and weight whole milligrams, as in the app.
-- Purity is fineness in parts per thousand (22K gold is 916, sterling silver 925).

-- The purities Zewar knows for each metal. Keep in step with STANDARDS in src/metals.ts.
create function public.zewar_is_purity(metal text, fineness smallint) returns boolean
language sql immutable set search_path = '' as $$
  select case metal
    when 'gold' then fineness in (999, 916, 875, 750, 585, 375)
    when 'silver' then fineness in (999, 958, 925, 900, 800)
    when 'platinum' then fineness in (999, 950, 900, 850)
    when 'palladium' then fineness in (999, 950, 500)
    else false
  end;
$$;

create table public.zewar_pieces (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  type text not null default 'other' check (
    type in ('ring', 'necklace', 'chain', 'bangle', 'bracelet', 'earrings', 'pendant', 'set', 'coin', 'bar', 'other')
  ),
  metal text not null default 'gold',
  fineness smallint not null,
  weight_mg bigint not null check (weight_mg > 0),
  gross_weight_mg bigint check (gross_weight_mg is null or gross_weight_mg >= weight_mg),
  purchase_date date,
  purchased_from text not null default '' check (char_length(purchased_from) <= 120),
  price_paid bigint not null default 0 check (price_paid >= 0),
  making_charges bigint check (making_charges is null or making_charges between 0 and price_paid),
  stones_value bigint check (stones_value is null or stones_value >= 0),
  -- Coins and bars: who struck or poured it, and its serial number.
  mint text not null default '' check (char_length(mint) <= 120),
  serial text not null default '' check (char_length(serial) <= 60),
  condition text not null default 'good' check (condition in ('new', 'excellent', 'good', 'worn', 'damaged')),
  status text not null default 'owned' check (status in ('owned', 'sold', 'gifted')),
  sold_date date,
  sold_price bigint check (sold_price is null or sold_price >= 0),
  notes text not null default '' check (char_length(notes) <= 4000),
  tags text[] not null default '{}' check (cardinality(tags) <= 20),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint zewar_pieces_purity check (public.zewar_is_purity(metal, fineness)),
  constraint zewar_pieces_sold_fields check (
    (status = 'sold' and sold_price is not null)
    or (status <> 'sold' and sold_price is null and sold_date is null)
  ),
  constraint zewar_pieces_sold_after_purchase check (
    sold_date is null or purchase_date is null or sold_date >= purchase_date
  )
);

create index zewar_pieces_user_id_idx on public.zewar_pieces (user_id);

create table public.zewar_piece_photos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  piece_id uuid not null references public.zewar_pieces (id) on delete cascade,
  -- <user id>/<piece id>/<photo id>.jpg in the private piece-photos bucket
  storage_path text not null unique,
  position smallint not null default 0 check (position between 0 and 11),
  created_at timestamptz not null default now(),
  constraint zewar_piece_photos_path_owner check (
    split_part(storage_path, '/', 1) = user_id::text
    and split_part(storage_path, '/', 2) = piece_id::text
  )
);

create index zewar_piece_photos_user_id_idx on public.zewar_piece_photos (user_id);
create index zewar_piece_photos_piece_id_idx on public.zewar_piece_photos (piece_id);

create table public.zewar_board_rates (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  metal text not null,
  fineness smallint not null,
  fils_per_gram bigint not null check (fils_per_gram > 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, metal, fineness),
  constraint zewar_board_rates_purity check (public.zewar_is_purity(metal, fineness))
);

-- Keeps updated_at honest whatever the client sends.
create function public.zewar_touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger zewar_pieces_touch before update on public.zewar_pieces
  for each row execute function public.zewar_touch_updated_at();
create trigger zewar_board_rates_touch before update on public.zewar_board_rates
  for each row execute function public.zewar_touch_updated_at();

-- A photo row may only point at a piece of the same owner, and only 12 per piece.
-- Locking the piece row first makes concurrent photo inserts for one piece take turns,
-- so two of them can't both see 11 photos and both get in.
create function public.zewar_check_photo() returns trigger
language plpgsql set search_path = '' as $$
begin
  perform 1 from public.zewar_pieces p
    where p.id = new.piece_id and p.user_id = new.user_id
    for update;
  if not found then
    raise exception 'That piece belongs to someone else or does not exist.' using errcode = '42501';
  end if;
  if (select count(*) from public.zewar_piece_photos x where x.piece_id = new.piece_id and x.id <> new.id) >= 12 then
    raise exception 'A piece can have at most 12 photos.' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger zewar_piece_photos_check before insert or update on public.zewar_piece_photos
  for each row execute function public.zewar_check_photo();

alter table public.zewar_pieces enable row level security;
alter table public.zewar_piece_photos enable row level security;
alter table public.zewar_board_rates enable row level security;

create policy "Owners read their pieces" on public.zewar_pieces
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Owners add their pieces" on public.zewar_pieces
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Owners change their pieces" on public.zewar_pieces
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Owners delete their pieces" on public.zewar_pieces
  for delete to authenticated using ((select auth.uid()) = user_id);

create policy "Owners read their photos" on public.zewar_piece_photos
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Owners add their photos" on public.zewar_piece_photos
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Owners change their photos" on public.zewar_piece_photos
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Owners delete their photos" on public.zewar_piece_photos
  for delete to authenticated using ((select auth.uid()) = user_id);

create policy "Owners read their rates" on public.zewar_board_rates
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Owners add their rates" on public.zewar_board_rates
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Owners change their rates" on public.zewar_board_rates
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Owners delete their rates" on public.zewar_board_rates
  for delete to authenticated using ((select auth.uid()) = user_id);

revoke all on public.zewar_pieces, public.zewar_piece_photos, public.zewar_board_rates from anon;
