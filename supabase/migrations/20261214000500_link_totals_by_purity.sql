-- Sifr values linked pieces itself, with the same live price it uses for its own metals,
-- so Zewar sends totals for each metal and purity instead of a row per piece.
drop function public.zewar_link_holdings(text);

create function public.zewar_link_holdings(p_token_hash text)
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
  group by p.metal, p.fineness
  order by p.metal, p.fineness desc;
$$;

revoke execute on function public.zewar_link_holdings(text) from public, anon, authenticated;
grant execute on function public.zewar_link_holdings(text) to service_role;
