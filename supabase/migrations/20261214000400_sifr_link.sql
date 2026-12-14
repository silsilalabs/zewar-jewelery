-- Linking Zewar to Sifr (see docs/sifr-link.md).
-- A person makes a one-time code in Zewar and types it into Sifr. Sifr's server trades
-- the code for a token that can read one summary of that person's pieces and, for a day
-- after linking, add the gold Sifr already tracked. Codes and tokens are stored only as
-- SHA-256 hashes. Everything here runs through the functions below; Zewar's `sifr` edge
-- function calls the service-role ones, and the browser calls only the owner ones.

-- The 4-character part before the secret, so a wrong guess can be counted against its code.
create table public.zewar_link_codes (
  id text primary key check (id ~ '^[2-9A-Z]{4}$'),
  user_id uuid not null references auth.users (id) on delete cascade,
  secret_hash text not null,
  expires_at timestamptz not null,
  attempts smallint not null default 0,
  used_at timestamptz,
  created_at timestamptz not null default now()
);

create index zewar_link_codes_user_id_idx on public.zewar_link_codes (user_id);

create table public.zewar_links (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  app text not null default 'sifr' check (app in ('sifr')),
  token_hash text not null unique,
  -- Until this time the link may also add pieces (the move of Sifr's own holdings).
  import_until timestamptz,
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at timestamptz
);

create index zewar_links_user_id_idx on public.zewar_links (user_id);

-- Which Sifr holding a piece came from, so sending the same one twice adds it once.
alter table public.zewar_pieces
  add column sifr_holding_id text check (char_length(sifr_holding_id) between 1 and 64);
create unique index zewar_pieces_sifr_holding_idx
  on public.zewar_pieces (user_id, sifr_holding_id) where sifr_holding_id is not null;

alter table public.zewar_link_codes enable row level security;
alter table public.zewar_links enable row level security;

-- Codes have no policies at all. People see their own links, but never the token hash.
revoke all on public.zewar_link_codes from anon, authenticated;
revoke all on public.zewar_links from anon, authenticated;
grant select (id, app, created_at, last_used_at, revoked_at) on public.zewar_links to authenticated;
create policy "Owners read their links" on public.zewar_links
  for select to authenticated using ((select auth.uid()) = user_id);

create function public.zewar_sha256(value text) returns text
language sql immutable set search_path = '' as $$
  select encode(sha256(convert_to(value, 'UTF8')), 'hex');
$$;

-- Random characters from an alphabet with no 0, 1, I or O, read from gen_random_uuid's
-- random bits (5 bits a character).
create function public.zewar_random_code(length integer) returns text
language plpgsql volatile set search_path = '' as $$
declare
  alphabet constant text := '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  bytes bytea := uuid_send(gen_random_uuid()) || uuid_send(gen_random_uuid());
  result text := '';
  i integer;
begin
  for i in 0 .. length - 1 loop
    -- Skip the version and variant bytes (6 and 8) of each UUID.
    result := result || substr(alphabet, (get_byte(bytes, (array[0,1,2,3,4,5,7,9,10,11,12,13,14,15,16,17])[i + 1]) % 32) + 1, 1);
  end loop;
  return result;
end;
$$;

-- For the signed-in person: a new code, valid 10 minutes, shown once. Shaped ZW-ABCD-EFGH-JKMN,
-- where ABCD finds the code and the rest is the secret.
create function public.zewar_create_link_code() returns text
language plpgsql volatile security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  code_id text;
  secret text;
begin
  if me is null then
    raise exception 'Sign in to connect an app.' using errcode = '42501';
  end if;
  delete from public.zewar_link_codes
    where user_id = me and (used_at is not null or expires_at < now());
  if (select count(*) from public.zewar_link_codes where user_id = me) >= 5 then
    raise exception 'You have several codes waiting. Use one or wait 10 minutes.' using errcode = '54000';
  end if;
  loop
    code_id := public.zewar_random_code(4);
    exit when not exists (select 1 from public.zewar_link_codes where id = code_id);
  end loop;
  secret := public.zewar_random_code(8);
  insert into public.zewar_link_codes (id, user_id, secret_hash, expires_at)
    values (code_id, me, public.zewar_sha256(secret), now() + interval '10 minutes');
  return 'ZW-' || code_id || '-' || substr(secret, 1, 4) || '-' || substr(secret, 5, 4);
end;
$$;

-- For Zewar's server: trades a code for a link. The caller makes the token and sends only
-- its hash. Wrong secrets count against the code, which stops working after 5.
create function public.zewar_exchange_link_code(p_code text, p_token_hash text)
returns uuid
language plpgsql volatile security definer set search_path = '' as $$
declare
  cleaned text := upper(regexp_replace(coalesce(p_code, ''), '[^0-9A-Za-z]', '', 'g'));
  code public.zewar_link_codes;
  link_id uuid;
begin
  if p_token_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'Bad token hash.' using errcode = '22023';
  end if;
  -- ZW + 4 + 8 characters
  if cleaned !~ '^ZW[2-9A-Z]{12}$' then
    raise exception 'That code doesn''t look right. It starts with ZW.' using errcode = 'P0001';
  end if;
  select * into code from public.zewar_link_codes where id = substr(cleaned, 3, 4) for update;
  if not found or code.used_at is not null or code.expires_at < now() or code.attempts >= 5 then
    raise exception 'That code has expired or was already used. Make a new one in Zewar.' using errcode = 'P0001';
  end if;
  if code.secret_hash <> public.zewar_sha256(substr(cleaned, 7)) then
    update public.zewar_link_codes set attempts = attempts + 1 where id = code.id;
    return null;
  end if;
  update public.zewar_link_codes set used_at = now() where id = code.id;
  -- One link to Sifr at a time: a new one replaces any earlier one.
  update public.zewar_links set revoked_at = now()
    where user_id = code.user_id and app = 'sifr' and revoked_at is null;
  insert into public.zewar_links (user_id, token_hash, import_until)
    values (code.user_id, p_token_hash, now() + interval '1 day')
    returning id into link_id;
  return link_id;
end;
$$;

-- For Zewar's server: the owner of a live token, noting that it was used.
create function public.zewar_link_owner(p_token_hash text)
returns table (user_id uuid, link_id uuid, can_import boolean)
language sql volatile security definer set search_path = '' as $$
  update public.zewar_links l set last_used_at = now()
    where l.token_hash = p_token_hash and l.revoked_at is null
    returning l.user_id, l.id, coalesce(l.import_until > now(), false);
$$;

-- For Zewar's server: only what the summary needs about a person's owned pieces.
-- No names, notes, shops, dates or photos.
create function public.zewar_link_holdings(p_token_hash text)
returns table (metal text, fineness smallint, weight_mg bigint, stones_value bigint, price_paid bigint)
language sql stable security definer set search_path = '' as $$
  select p.metal, p.fineness, p.weight_mg, p.stones_value, p.price_paid
  from public.zewar_pieces p
  join public.zewar_links l on l.user_id = p.user_id
  where l.token_hash = p_token_hash and l.revoked_at is null and p.status = 'owned';
$$;

-- For Zewar's server: adds Sifr's holdings as pieces, once each, and answers with every
-- Sifr id Zewar now has, so Sifr deletes only those.
create function public.zewar_link_import(p_token_hash text, p_holdings jsonb)
returns text[]
language plpgsql volatile security definer set search_path = '' as $$
declare
  owner uuid;
  h jsonb;
begin
  select l.user_id into owner from public.zewar_links l
    where l.token_hash = p_token_hash and l.revoked_at is null and l.import_until > now();
  if owner is null then
    raise exception 'This link can no longer add pieces. Connect again to move them.' using errcode = '42501';
  end if;
  if jsonb_typeof(p_holdings) <> 'array' or jsonb_array_length(p_holdings) > 200 then
    raise exception 'Send up to 200 holdings at a time.' using errcode = '22023';
  end if;
  for h in select * from jsonb_array_elements(p_holdings) loop
    insert into public.zewar_pieces
      (user_id, sifr_holding_id, name, type, metal, fineness, weight_mg, price_paid, notes)
    values (
      owner,
      h ->> 'id',
      left(coalesce(nullif(btrim(h ->> 'name'), ''), 'From Sifr'), 120),
      'other',
      h ->> 'metal',
      (h ->> 'fineness')::smallint,
      (h ->> 'weightMg')::bigint,
      coalesce((h ->> 'costFils')::bigint, 0),
      'Moved from Sifr'
    )
    on conflict (user_id, sifr_holding_id) where sifr_holding_id is not null do nothing;
  end loop;
  return array(
    select p.sifr_holding_id from public.zewar_pieces p
    where p.user_id = owner and p.sifr_holding_id in
      (select x ->> 'id' from jsonb_array_elements(p_holdings) x)
  );
end;
$$;

-- For Zewar's server: ends a link from Sifr's side.
create function public.zewar_link_revoke(p_token_hash text) returns boolean
language sql volatile security definer set search_path = '' as $$
  with done as (
    update public.zewar_links set revoked_at = now()
      where token_hash = p_token_hash and revoked_at is null
      returning 1
  )
  select exists (select 1 from done);
$$;

-- For the signed-in person: ends one of their links from Zewar's side.
create function public.zewar_revoke_link(p_link_id uuid) returns void
language sql volatile security definer set search_path = '' as $$
  update public.zewar_links set revoked_at = now()
    where id = p_link_id and user_id = (select auth.uid()) and revoked_at is null;
$$;

revoke execute on function public.zewar_sha256(text) from public, anon, authenticated;
revoke execute on function public.zewar_random_code(integer) from public, anon, authenticated;
revoke execute on function public.zewar_create_link_code() from public, anon;
revoke execute on function public.zewar_exchange_link_code(text, text) from public, anon, authenticated;
revoke execute on function public.zewar_link_owner(text) from public, anon, authenticated;
revoke execute on function public.zewar_link_holdings(text) from public, anon, authenticated;
revoke execute on function public.zewar_link_import(text, jsonb) from public, anon, authenticated;
revoke execute on function public.zewar_link_revoke(text) from public, anon, authenticated;
revoke execute on function public.zewar_revoke_link(uuid) from public, anon;
grant execute on function public.zewar_create_link_code() to authenticated;
grant execute on function public.zewar_revoke_link(uuid) to authenticated;
grant execute on function public.zewar_exchange_link_code(text, text) to service_role;
grant execute on function public.zewar_link_owner(text) to service_role;
grant execute on function public.zewar_link_holdings(text) to service_role;
grant execute on function public.zewar_link_import(text, jsonb) to service_role;
grant execute on function public.zewar_link_revoke(text) to service_role;
