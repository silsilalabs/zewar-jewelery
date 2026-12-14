-- Two fixes to the Sifr link.
--
-- 1. One live Sifr link per person, even when two codes are traded at the same moment:
--    exchanges for the same person wait for each other, and a unique index backs that up.
-- 2. A move from Sifr must give every holding an id. Without one a piece couldn't be matched
--    on a retry, so it would be added again each time and never acknowledged.

create unique index zewar_links_one_live_per_app
  on public.zewar_links (user_id, app) where revoked_at is null;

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
  insert into public.zewar_links (user_id, token_hash, import_until)
    values (code.user_id, p_token_hash, now() + interval '1 day')
    returning id into link_id;
  return link_id;
end;
$$;

create or replace function public.zewar_link_import(p_token_hash text, p_holdings jsonb)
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
  -- Check every holding before adding any, so a bad one leaves nothing half done.
  if exists (
    select 1 from jsonb_array_elements(p_holdings) x
    where jsonb_typeof(x) <> 'object'
      or jsonb_typeof(x -> 'id') is distinct from 'string'
      or btrim(x ->> 'id') = ''
      or length(x ->> 'id') > 100
  ) then
    raise exception 'Every holding needs an id.' using errcode = '22023';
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

revoke execute on function public.zewar_exchange_link_code(text, text) from public, anon, authenticated;
revoke execute on function public.zewar_link_import(text, jsonb) from public, anon, authenticated;
grant execute on function public.zewar_exchange_link_code(text, text) to service_role;
grant execute on function public.zewar_link_import(text, jsonb) to service_role;
