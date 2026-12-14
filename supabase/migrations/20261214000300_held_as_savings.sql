-- Jewellery kept as savings rather than worn. The zakat estimate counts it even when
-- worn jewellery is left out. Coins and bars always count, so they never set it.
alter table public.zewar_pieces
  add column held_as_savings boolean not null default false,
  add constraint zewar_pieces_savings_jewellery check (not held_as_savings or type not in ('coin', 'bar'));
