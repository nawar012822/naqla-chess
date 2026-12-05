-- NAQLA notifications (additive; safe to re-run). Nothing existing is altered or dropped.
-- Tables: notifications, notification_prefs. Functions: emit_notification (browser), notify_internal (server only).

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in (
    'friend_request','friend_accepted','challenge','message',
    'tournament_started','tournament_reminder','tournament_result',
    'learning_reminder','lesson_unlocked','achievement',
    'moderation_action','appeal_result','welcome','announcement')),
  category text not null check (category in ('social','tournament','learning','moderation','system')),
  params jsonb not null default '{}'::jsonb check (pg_column_size(params) <= 2048),
  link text check (link is null or (link like '/%' and link not like '//%' and length(link) <= 200)),
  dedupe_key text check (dedupe_key is null or length(dedupe_key) <= 120),
  sender_id uuid references auth.users (id) on delete set null,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists notifications_user_created_idx on public.notifications (user_id, created_at desc);
create unique index if not exists notifications_dedupe_idx on public.notifications (user_id, dedupe_key) where dedupe_key is not null;
alter table public.notifications enable row level security;

drop policy if exists "notifications readable by owner" on public.notifications;
create policy "notifications readable by owner" on public.notifications for select using (auth.uid() = user_id);
drop policy if exists "notifications updatable by owner" on public.notifications;
create policy "notifications updatable by owner" on public.notifications for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "notifications deletable by owner" on public.notifications;
create policy "notifications deletable by owner" on public.notifications for delete using (auth.uid() = user_id);

-- Browser role can only flip read_at; it can never insert or rewrite content.
revoke all on public.notifications from anon, authenticated;
grant select, delete on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;

create table if not exists public.notification_prefs (
  user_id uuid primary key references auth.users (id) on delete cascade,
  social boolean not null default true,
  tournament boolean not null default true,
  learning boolean not null default true,
  system boolean not null default true,
  muted boolean not null default false,
  learning_reminder_hour smallint check (learning_reminder_hour is null or learning_reminder_hour between 0 and 23),
  updated_at timestamptz not null default now()
);
alter table public.notification_prefs enable row level security;
drop policy if exists "prefs readable by owner" on public.notification_prefs;
create policy "prefs readable by owner" on public.notification_prefs for select using (auth.uid() = user_id);
drop policy if exists "prefs insertable by owner" on public.notification_prefs;
create policy "prefs insertable by owner" on public.notification_prefs for insert with check (auth.uid() = user_id);
drop policy if exists "prefs updatable by owner" on public.notification_prefs;
create policy "prefs updatable by owner" on public.notification_prefs for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
revoke all on public.notification_prefs from anon, authenticated;
grant select, insert, update on public.notification_prefs to authenticated;
drop trigger if exists notification_prefs_touch on public.notification_prefs;
create trigger notification_prefs_touch before update on public.notification_prefs for each row execute function public.touch_updated_at();

create or replace function public.notification_category(k text) returns text
language sql immutable as $$
  select case k
    when 'friend_request' then 'social' when 'friend_accepted' then 'social' when 'challenge' then 'social' when 'message' then 'social'
    when 'tournament_started' then 'tournament' when 'tournament_reminder' then 'tournament' when 'tournament_result' then 'tournament'
    when 'learning_reminder' then 'learning' when 'lesson_unlocked' then 'learning' when 'achievement' then 'learning'
    when 'moderation_action' then 'moderation' when 'appeal_result' then 'moderation'
    when 'welcome' then 'system' when 'announcement' then 'system'
    else null end
$$;

-- Server-side only: other database code (triggers, security-definer functions) calls this.
-- Respects the person's category switches; moderation notices are always delivered.
create or replace function public.notify_internal(target uuid, k text, p jsonb default '{}'::jsonb, lnk text default null, dedupe text default null, sender uuid default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare cat text := public.notification_category(k); allowed boolean := true; new_id uuid;
begin
  if cat is null or target is null then return null; end if;
  if cat in ('social','tournament','learning','system') then
    execute format('select coalesce((select %I from public.notification_prefs where user_id = $1), true)', cat) into allowed using target;
  end if;
  if not allowed then return null; end if;
  insert into public.notifications (user_id, kind, category, params, link, dedupe_key, sender_id)
  values (target, k, cat, coalesce(p, '{}'::jsonb), lnk, dedupe, sender)
  on conflict (user_id, dedupe_key) where dedupe_key is not null do nothing
  returning id into new_id;
  delete from public.notifications where user_id = target and created_at < now() - interval '90 days';
  return new_id;
end $$;
revoke all on function public.notify_internal(uuid, text, jsonb, text, text, uuid) from public, anon, authenticated;

-- Browser entry point. Self notifications are limited to the person's own learning/system events;
-- notifications to someone else are limited to social kinds (rate limited) or staff-only kinds.
create or replace function public.emit_notification(target uuid, k text, p jsonb default '{}'::jsonb, lnk text default null, dedupe text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); cat text := public.notification_category(k);
begin
  if me is null then raise exception 'not signed in' using errcode = '42501'; end if;
  if cat is null then raise exception 'unknown kind' using errcode = '22023'; end if;
  if public.is_suspended(me) then raise exception 'suspended' using errcode = '42501'; end if;
  if target = me then
    if k not in ('learning_reminder','lesson_unlocked','achievement','tournament_reminder','welcome') then
      raise exception 'not allowed' using errcode = '42501';
    end if;
  elsif k in ('friend_request','friend_accepted','challenge','message') then
    if (select count(*) from public.notifications where sender_id = me and user_id = target and created_at > now() - interval '1 minute') >= 5
       or (select count(*) from public.notifications where sender_id = me and created_at > now() - interval '1 hour') >= 60 then
      raise exception 'rate limited' using errcode = '54000';
    end if;
  elsif k in ('moderation_action','appeal_result') then
    if not public.can_moderate() then raise exception 'forbidden' using errcode = '42501'; end if;
  elsif k in ('tournament_started','tournament_result','announcement') then
    if not (public.can_moderate() or public.can_organize_tournaments()) then raise exception 'forbidden' using errcode = '42501'; end if;
  else
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return public.notify_internal(target, k, p, lnk, dedupe, case when target = me then null else me end);
end $$;
revoke all on function public.emit_notification(uuid, text, jsonb, text, text) from public, anon;
grant execute on function public.emit_notification(uuid, text, jsonb, text, text) to authenticated;

-- Events produced by the database itself.
create or replace function public.notify_on_profile_created() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.notify_internal(new.id, 'welcome', '{}'::jsonb, '/academy', 'welcome');
  return new;
end $$;
drop trigger if exists notify_welcome on public.profiles;
create trigger notify_welcome after insert on public.profiles for each row execute function public.notify_on_profile_created();

create or replace function public.notify_on_status_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status is distinct from old.status and new.status in ('suspended','active') then
    perform public.notify_internal(new.id, 'moderation_action',
      jsonb_build_object('status', new.status, 'reason', left(coalesce(new.suspended_reason, ''), 300), 'until', new.suspended_until),
      '/account', null);
  end if;
  return new;
end $$;
drop trigger if exists notify_status_change on public.profiles;
create trigger notify_status_change after update of status on public.profiles for each row execute function public.notify_on_status_change();

-- Live updates in the open app (RLS still decides who receives what).
do $$ begin
  alter publication supabase_realtime add table public.notifications;
exception when duplicate_object then null; end $$;

alter table public.notification_prefs add column if not exists muted boolean not null default false;

-- Anti-spam and mute: "mute all" silences everything except moderation notices, and an identical
-- unread notification (same kind, same data) within ten minutes is not created twice.
create or replace function public.notify_internal(target uuid, k text, p jsonb default '{}'::jsonb, lnk text default null, dedupe text default null, sender uuid default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare cat text := public.notification_category(k); allowed boolean := true; is_muted boolean := false; new_id uuid; body jsonb := coalesce(p, '{}'::jsonb);
begin
  if cat is null or target is null then return null; end if;
  if cat <> 'moderation' then
    select coalesce(muted, false) into is_muted from public.notification_prefs where user_id = target;
    if coalesce(is_muted, false) then return null; end if;
  end if;
  if cat in ('social','tournament','learning','system') then
    execute format('select coalesce((select %I from public.notification_prefs where user_id = $1), true)', cat) into allowed using target;
  end if;
  if not allowed then return null; end if;
  if exists (select 1 from public.notifications where user_id = target and kind = k and params = body and read_at is null and created_at > now() - interval '10 minutes') then
    return null;
  end if;
  insert into public.notifications (user_id, kind, category, params, link, dedupe_key, sender_id)
  values (target, k, cat, body, lnk, dedupe, sender)
  on conflict (user_id, dedupe_key) where dedupe_key is not null do nothing
  returning id into new_id;
  delete from public.notifications where user_id = target and created_at < now() - interval '90 days';
  return new_id;
end $$;
revoke all on function public.notify_internal(uuid, text, jsonb, text, text, uuid) from public, anon, authenticated;

-- Tournament events written by the database itself, so they cannot be forgotten by a client.
create or replace function public.notify_on_tournament_status() returns trigger
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  if new.status is distinct from old.status and new.status in ('running','finished','canceled') then
    for r in select user_id from public.tournament_entries where tournament_id = new.id and status = 'registered' loop
      perform public.notify_internal(r.user_id,
        case when new.status = 'running' then 'tournament_started' else 'tournament_result' end,
        jsonb_build_object('tournament', left(new.name, 80), 'status', new.status),
        '/tournaments', 'tournament-' || new.id || '-' || new.status);
    end loop;
  end if;
  return new;
end $$;
drop trigger if exists notify_tournament_status on public.tournaments;
create trigger notify_tournament_status after update of status on public.tournaments for each row execute function public.notify_on_tournament_status();

-- Achievements: a notification the moment one is earned (title comes from the i18n key ach.<code>).
create or replace function public.notify_on_achievement() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.notify_internal(new.user_id, 'achievement', jsonb_build_object('code', new.code), '/profile', 'achievement-' || new.code);
  return new;
end $$;
drop trigger if exists notify_achievement on public.user_achievements;
create trigger notify_achievement after insert on public.user_achievements for each row execute function public.notify_on_achievement();

-- Keep the category map in step with the kinds the community track writes directly.
create or replace function public.notification_category(k text) returns text
language sql immutable as $$
  select case k
    when 'friend_request' then 'social' when 'friend_accepted' then 'social' when 'challenge' then 'social' when 'message' then 'social'
    when 'tournament_started' then 'tournament' when 'tournament_reminder' then 'tournament' when 'tournament_result' then 'tournament'
    when 'learning_reminder' then 'learning' when 'lesson_unlocked' then 'learning' when 'achievement' then 'learning'
    when 'moderation_action' then 'moderation' when 'appeal_result' then 'moderation'
    when 'moderation_mute' then 'moderation' when 'moderation_warning' then 'moderation'
    when 'moderation_ban' then 'moderation' when 'moderation_hide' then 'moderation'
    when 'welcome' then 'system' when 'announcement' then 'system'
    else null end
$$;
