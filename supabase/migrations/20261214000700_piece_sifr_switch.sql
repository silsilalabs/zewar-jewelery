-- A piece can stay in Zewar without counting in a connected Sifr's Net Worth.
-- Pieces count by default, so the totals Sifr gets don't change until someone turns one off.
alter table public.zewar_pieces
  add column if not exists include_in_sifr boolean not null default true;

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
  where l.token_hash = p_token_hash and l.revoked_at is null and p.status = 'owned'
    and p.include_in_sifr
  group by p.metal, p.fineness
  order by p.metal, p.fineness desc;
$$;

revoke execute on function public.zewar_link_holdings(text) from public, anon, authenticated;
grant execute on function public.zewar_link_holdings(text) to service_role;
