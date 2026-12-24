-- Property beside stocks and ETFs. It is one unit with the person's own estimate as its
-- price. What it's kept for matters to zakat (src/zakat.ts), and money put in after buying,
-- such as a renovation, adds to what was paid.

alter table public.zewar_holdings
  drop constraint zewar_holdings_kind_check,
  add constraint zewar_holdings_kind_check check (kind in ('stock', 'etf', 'property')),
  add column property_use text check (property_use in ('home', 'rent', 'resale')),
  add constraint zewar_holdings_property_use check (
    (kind = 'property') = (property_use is not null)
  );

alter table public.zewar_holding_entries
  drop constraint zewar_holding_entries_type_check,
  add constraint zewar_holding_entries_type_check
    check (type in ('buy', 'cost', 'sell', 'dividend')),
  drop constraint zewar_holding_entries_fields,
  add constraint zewar_holding_entries_fields check (
    case when type in ('dividend', 'cost')
      then amount_e6 is not null and units_e8 is null and price_e6 is null
      else amount_e6 is null and units_e8 is not null and price_e6 is not null
    end
  );
