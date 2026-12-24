-- What a connected Sifr may see (docs/sifr-link.md). Until now a link shared jewellery totals
-- and promised nothing else, so investments and property stay off until the person turns
-- them on, for links that exist already too. The choice is made with the code and can be
-- changed later without a new one.

alter table public.zewar_link_codes
  add column share_jewellery boolean not null default true,
  add column share_investments boolean not null default false,
  add column share_property boolean not null default false;

alter table public.zewar_links
  add column share_jewellery boolean not null default true,
  add column share_investments boolean not null default false,
  add column share_property boolean not null default false;

grant select (share_jewellery, share_investments, share_property)
  on public.zewar_links to authenticated;

-- One investment or property can stay out of Sifr, as a piece can. It only matters once its
-- kind is shared.
alter table public.zewar_holdings
  add column include_in_sifr boolean not null default true;

-- The defaults keep a call without arguments working as before.
drop function public.zewar_create_link_code();
create function public.zewar_create_link_code(
  p_jewellery boolean default true,
  p_investments boolean default false,
  p_property boolean default false
) returns text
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
  insert into public.zewar_link_codes
      (id, user_id, secret_hash, expires_at, share_jewellery, share_investments, share_property)
    values (code_id, me, public.zewar_sha256(secret), now() + interval '10 minutes',
      coalesce(p_jewellery, false), coalesce(p_investments, false), coalesce(p_property, false));
  return 'ZW-' || code_id || '-' || substr(secret, 1, 4) || '-' || substr(secret, 5, 4);
end;
$$;

-- As before, and the new link takes what its code agreed to share.
create or replace function public.zewar_exchange_link_code(p_code text, p_token_hash text)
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
  -- One link to Sifr at a time: exchanges for the same person take turns, and a new link
  -- replaces any earlier one.
  perform pg_advisory_xact_lock(hashtextextended('zewar-sifr-link:' || code.user_id::text, 0));
  update public.zewar_links set revoked_at = now()
    where user_id = code.user_id and app = 'sifr' and revoked_at is null;
  insert into public.zewar_links
      (user_id, token_hash, import_until, share_jewellery, share_investments, share_property)
    values (code.user_id, p_token_hash, now() + interval '1 day',
      code.share_jewellery, code.share_investments, code.share_property)
    returning id into link_id;
  return link_id;
end;
$$;

-- For the signed-in person: changes what one of their live links shares. False when they
-- have no such link.
create function public.zewar_set_link_sharing(
  p_link_id uuid,
  p_jewellery boolean,
  p_investments boolean,
  p_property boolean
) returns boolean
language sql volatile security definer set search_path = '' as $$
  with done as (
    update public.zewar_links set
        share_jewellery = coalesce(p_jewellery, false),
        share_investments = coalesce(p_investments, false),
        share_property = coalesce(p_property, false)
      where id = p_link_id and user_id = (select auth.uid()) and revoked_at is null
      returning 1
  )
  select exists (select 1 from done);
$$;

-- The owner of a live token, now with what the link shares.
drop function public.zewar_link_owner(text);
create function public.zewar_link_owner(p_token_hash text)
returns table (
  user_id uuid,
  link_id uuid,
  can_import boolean,
  share_jewellery boolean,
  share_investments boolean,
  share_property boolean
)
language sql volatile security definer set search_path = '' as $$
  update public.zewar_links l set last_used_at = now()
    where l.token_hash = p_token_hash and l.revoked_at is null
    returning l.user_id, l.id, coalesce(l.import_until > now(), false),
      l.share_jewellery, l.share_investments, l.share_property;
$$;

-- As before, and empty when the link doesn't share jewellery.
create or replace function public.zewar_link_holdings(p_token_hash text)
returns table (
  metal text,
  fineness smallint,
  piece_count integer,
  weight_mg bigint,
  stones_value bigint,
  price_paid bigint
)
language sql stable security definer set search_path = '' as $$
  select p.metal, p.fineness, count(*)::integer, sum(p.weight_mg)::bigint,
    coalesce(sum(p.stones_value), 0)::bigint, sum(p.price_paid)::bigint
  from public.zewar_pieces p
  join public.zewar_links l on l.user_id = p.user_id
  where l.token_hash = p_token_hash and l.revoked_at is null and l.share_jewellery
    and p.status = 'owned' and p.include_in_sifr
  group by p.metal, p.fineness
  order by p.metal, p.fineness desc;
$$;

-- For Zewar's server: the investments and property a link shares, each with its entries, for
-- src/sifrSummary.ts to value. It's one JSON answer because the API cuts long lists of rows
-- short, and a holding missing from the summary looks sold to Sifr.
create function public.zewar_link_investments(p_token_hash text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(
    to_jsonb(h) || jsonb_build_object('entries', (
      select coalesce(jsonb_agg(to_jsonb(e)), '[]'::jsonb)
      from public.zewar_holding_entries e where e.holding_id = h.id
    ))
    order by h.created_at, h.id
  ), '[]'::jsonb)
  from public.zewar_holdings h
  join public.zewar_links l on l.user_id = h.user_id
  where l.token_hash = p_token_hash and l.revoked_at is null and h.include_in_sifr
    and case when h.kind = 'property' then l.share_property else l.share_investments end;
$$;

revoke execute on function public.zewar_create_link_code(boolean, boolean, boolean) from public, anon;
revoke execute on function public.zewar_set_link_sharing(uuid, boolean, boolean, boolean) from public, anon;
revoke execute on function public.zewar_link_owner(text) from public, anon, authenticated;
revoke execute on function public.zewar_link_investments(text) from public, anon, authenticated;
grant execute on function public.zewar_create_link_code(boolean, boolean, boolean) to authenticated;
grant execute on function public.zewar_set_link_sharing(uuid, boolean, boolean, boolean) to authenticated;
grant execute on function public.zewar_link_owner(text) to service_role;
grant execute on function public.zewar_link_investments(text) to service_role;
