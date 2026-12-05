-- Friend presence: "show a friend's online status when available" (spec 5.6).
-- Additive only. A tiny heartbeat table with no direct table access: reads and writes go through two
-- security-definer functions, so a player can never enumerate everyone who is online.

create table if not exists public.user_presence (
  user_id uuid primary key references auth.users (id) on delete cascade,
  last_seen_at timestamptz not null default now()
);

alter table public.user_presence enable row level security;

create or replace function public.presence_touch()
returns void
language sql
security definer
set search_path to 'public'
as $fn$
  insert into public.user_presence (user_id, last_seen_at)
  values (auth.uid(), now())
  on conflict (user_id) do update set last_seen_at = now();
$fn$;

create or replace function public.friends_presence()
returns table (user_id uuid, last_seen_at timestamptz)
language sql
stable
security definer
set search_path to 'public'
as $fn$
  select p.user_id, p.last_seen_at
  from public.user_presence p
  where auth.uid() is not null
    and public.are_friends(auth.uid(), p.user_id)
    and not public.is_blocked(auth.uid(), p.user_id)
    and not public.is_blocked(p.user_id, auth.uid());
$fn$;

revoke all on function public.presence_touch() from public;
revoke all on function public.friends_presence() from public;
grant execute on function public.presence_touch() to authenticated;
grant execute on function public.friends_presence() to authenticated;
