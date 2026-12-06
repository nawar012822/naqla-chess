-- The board colour follows the account, like the sound switch (same table, same own-row policies).
-- Additive: one nullable column. Null means "never chose", so the device's choice or the default
-- applies. Run after 2026-12-06-user-settings.sql.
alter table public.user_settings
  add column if not exists board_theme text
  check (board_theme is null or board_theme in ('green','wood','blue','grey','contrast','mono','tournament','walnut','midnight','stone'));
