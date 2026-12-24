-- The shape a piece shows when it has no photo, or null for the usual one for its type.
-- Only the form is checked here, so adding shapes to src/pieceIcons.ts needs no migration;
-- the app ignores a name it doesn't know.
alter table public.zewar_pieces
  add column icon text check (icon ~ '^[a-z]+(-[a-z]+)+$' and char_length(icon) <= 40);
