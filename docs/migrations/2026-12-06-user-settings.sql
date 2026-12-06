-- ---------------------------------------------------------------------------
-- Per-account settings that are not notifications and not privacy (spec 5.7)
--
-- The board sounds are the first of these: a mute switch in settings has to follow the person to
-- another device, so the choice lives here and the device keeps a copy for the moment a move is
-- played. One row per account, created on the first change.
--
-- Additive: one table, own-row policies, nothing else touched.
-- ---------------------------------------------------------------------------

create table if not exists public.user_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  sounds boolean not null default true,
  updated_at timestamptz not null default now()
);

alter table public.user_settings enable row level security;

drop policy if exists user_settings_read_own on public.user_settings;
create policy user_settings_read_own on public.user_settings for select using (auth.uid() = user_id);

drop policy if exists user_settings_insert_own on public.user_settings;
create policy user_settings_insert_own on public.user_settings for insert with check (auth.uid() = user_id);

drop policy if exists user_settings_update_own on public.user_settings;
create policy user_settings_update_own on public.user_settings for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

grant select, insert, update on public.user_settings to authenticated;
