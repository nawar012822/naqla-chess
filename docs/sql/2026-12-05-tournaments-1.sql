-- Tournaments, part 1 (commissioning document 5.13): tables, rules and the functions the app calls.
--
-- Additive and safe to re-run. Nothing here drops or rewrites existing data.
-- Everything is reached through security-definer functions: the tables carry row level security
-- with no policies and no direct grants, so the browser can only do what these functions allow.

-- ---------------------------------------------------------------------------
-- tournaments: one row per competition
--   status lifecycle: published -> running -> finished, or canceled from any live state
--   "upcoming" and "open" are not stored: they are derived from the registration window, so the
--   list is correct without a scheduled job.
-- ---------------------------------------------------------------------------
create table if not exists public.tournaments (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  format text not null check (format in ('round_robin', 'swiss', 'knockout', 'friendly')),
  time_control text not null,
  max_players integer not null check (max_players between 2 and 128),
  rounds_planned integer not null check (rounds_planned between 1 and 30),
  registration_opens_at timestamptz not null default now(),
  starts_at timestamptz not null,
  status text not null default 'published' check (status in ('published', 'running', 'finished', 'canceled')),
  cancel_reason text,
  created_by uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint tournaments_name_length check (length(btrim(name)) between 3 and 80),
  constraint tournaments_registration_window check (registration_opens_at <= starts_at)
);

create index if not exists tournaments_starts_at_idx on public.tournaments (status, starts_at);

drop trigger if exists tournaments_touch_updated_at on public.tournaments;
create trigger tournaments_touch_updated_at
  before update on public.tournaments
  for each row execute function public.touch_updated_at();

alter table public.tournaments enable row level security;
revoke all on public.tournaments from anon, authenticated;

-- ---------------------------------------------------------------------------
-- tournament_entries: who is registered in what
--   status: registered -> withdrawn (the player left) or removed (the organizer took them out)
-- ---------------------------------------------------------------------------
create table if not exists public.tournament_entries (
  tournament_id uuid not null references public.tournaments (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  status text not null default 'registered' check (status in ('registered', 'withdrawn', 'removed')),
  seed integer,
  registered_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (tournament_id, user_id)
);

create index if not exists tournament_entries_user_idx on public.tournament_entries (user_id, status);

drop trigger if exists tournament_entries_touch_updated_at on public.tournament_entries;
create trigger tournament_entries_touch_updated_at
  before update on public.tournament_entries
  for each row execute function public.touch_updated_at();

alter table public.tournament_entries enable row level security;
revoke all on public.tournament_entries from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Who may create and run a tournament: the owner and admins. The organizer of a single
-- tournament is whoever created it, and they can cancel their own.
-- ---------------------------------------------------------------------------
create or replace function public.can_organize_tournaments()
returns boolean
language sql
stable security definer
set search_path = public
as $$
  select public.has_role(array['owner', 'admin']);
$$;

-- ---------------------------------------------------------------------------
-- The published rules of the tournaments system, in one place so the app and the database agree.
-- ---------------------------------------------------------------------------
create or replace function public.tournament_rules()
returns jsonb
language sql
immutable
as $$
  select jsonb_build_object(
    'formats', jsonb_build_array('round_robin', 'swiss', 'knockout', 'friendly'),
    'min_players', 2,
    'max_players', 128,
    'registration_closes_at_start', true,
    'withdraw_allowed_before_start', true,
    'withdraw_after_start_by_organizer_only', true,
    'points', jsonb_build_object('win', 1, 'draw', 0.5, 'loss', 0)
  );
$$;

grant execute on function public.tournament_rules() to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Create a tournament. Owner/admin only. Validates everything the database must not accept.
-- ---------------------------------------------------------------------------
create or replace function public.create_tournament(
  p_name text,
  p_format text,
  p_time_control text,
  p_max_players integer,
  p_starts_at timestamptz,
  p_rounds integer default null,
  p_description text default null,
  p_registration_opens_at timestamptz default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  new_id uuid;
  clean_name text := btrim(coalesce(p_name, ''));
  clean_time text := btrim(coalesce(p_time_control, ''));
  opens_at timestamptz := coalesce(p_registration_opens_at, now());
  planned integer;
begin
  if auth.uid() is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  if not public.can_organize_tournaments() then
    raise exception 'only the owner and admins can create tournaments' using errcode = '42501';
  end if;
  if public.is_suspended(auth.uid()) then
    raise exception 'suspended accounts cannot create tournaments' using errcode = '42501';
  end if;
  if length(clean_name) < 3 or length(clean_name) > 80 then
    raise exception 'name must be 3 to 80 characters' using errcode = '22023';
  end if;
  if p_format not in ('round_robin', 'swiss', 'knockout', 'friendly') then
    raise exception 'unknown format: %', p_format using errcode = '22023';
  end if;
  if clean_time = '' or length(clean_time) > 20 then
    raise exception 'time control is required' using errcode = '22023';
  end if;
  if p_max_players is null or p_max_players < 2 or p_max_players > 128 then
    raise exception 'player count must be between 2 and 128' using errcode = '22023';
  end if;
  if p_starts_at is null or p_starts_at < now() + interval '10 minutes' then
    raise exception 'start time must be at least 10 minutes from now' using errcode = '22023';
  end if;
  if opens_at > p_starts_at then
    raise exception 'registration cannot open after the start' using errcode = '22023';
  end if;

  -- A plan for the number of rounds, derived from the format and the player count.
  planned := coalesce(p_rounds, case p_format
    when 'round_robin' then greatest(1, p_max_players - 1)
    when 'swiss' then least(7, greatest(3, ceil(log(2, p_max_players))::int + 1))
    when 'knockout' then greatest(1, ceil(log(2, p_max_players))::int)
    else 1
  end);
  if planned < 1 or planned > 30 then
    raise exception 'rounds must be between 1 and 30' using errcode = '22023';
  end if;
  if p_format = 'knockout' then
    -- a knockout needs a power of two of slots, otherwise byes decide the bracket
    if p_max_players & (p_max_players - 1) <> 0 then
      raise exception 'a knockout needs 2, 4, 8, 16, 32, 64 or 128 players' using errcode = '22023';
    end if;
  end if;

  insert into public.tournaments (name, description, format, time_control, max_players, rounds_planned, registration_opens_at, starts_at, created_by)
  values (clean_name, nullif(btrim(coalesce(p_description, '')), ''), p_format, clean_time, p_max_players, planned, opens_at, p_starts_at, auth.uid())
  returning id into new_id;

  insert into public.audit_log (actor_id, action, detail)
  values (auth.uid(), 'tournament.create', jsonb_build_object('tournament', new_id, 'name', clean_name, 'format', p_format));

  return jsonb_build_object('id', new_id);
end;
$$;

revoke all on function public.create_tournament(text, text, text, integer, timestamptz, integer, text, timestamptz) from public;
grant execute on function public.create_tournament(text, text, text, integer, timestamptz, integer, text, timestamptz) to authenticated;

-- ---------------------------------------------------------------------------
-- The list behind every tab of the page. Signed-out visitors see the same public fields;
-- my_entry is null for them, can_manage is false.
-- ---------------------------------------------------------------------------
create or replace function public.tournament_list(p_scope text default null)
returns table (
  id uuid,
  name text,
  description text,
  format text,
  time_control text,
  max_players integer,
  rounds_planned integer,
  registration_opens_at timestamptz,
  starts_at timestamptz,
  status text,
  cancel_reason text,
  players integer,
  my_entry text,
  can_manage boolean,
  created_at timestamptz
)
language sql
stable security definer
set search_path = public
as $$
  select
    t.id, t.name, t.description, t.format, t.time_control, t.max_players, t.rounds_planned,
    t.registration_opens_at, t.starts_at, t.status, t.cancel_reason,
    (select count(*)::int from public.tournament_entries e where e.tournament_id = t.id and e.status = 'registered') as players,
    (select e.status from public.tournament_entries e where e.tournament_id = t.id and e.user_id = auth.uid()) as my_entry,
    (auth.uid() is not null and (t.created_by = auth.uid() or public.can_organize_tournaments())) as can_manage,
    t.created_at
  from public.tournaments t
  where case coalesce(p_scope, 'all')
    when 'upcoming' then t.status = 'published' and now() < t.registration_opens_at
    when 'open' then t.status = 'published' and now() >= t.registration_opens_at and now() < t.starts_at
    when 'running' then t.status = 'running'
    when 'past' then t.status in ('finished', 'canceled')
    when 'all' then true
    else false
  end
  order by
    case when t.status = 'published' then 0 when t.status = 'running' then 1 else 2 end,
    case when t.status in ('finished', 'canceled') then t.starts_at end desc nulls last,
    t.starts_at asc;
$$;

grant execute on function public.tournament_list(text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Participants of one tournament. Display names only: no email, no account id beyond the
-- row identity the client needs to recognise its own entry.
-- ---------------------------------------------------------------------------
create or replace function public.tournament_participants(p_tournament_id uuid)
returns table (user_id uuid, display_name text, seed integer, registered_at timestamptz)
language sql
stable security definer
set search_path = public
as $$
  select e.user_id, coalesce(nullif(btrim(p.display_name), ''), 'لاعب') as display_name, e.seed, e.registered_at
  from public.tournament_entries e
  left join public.profiles p on p.id = e.user_id
  where e.tournament_id = p_tournament_id and e.status = 'registered'
  order by e.seed nulls last, e.registered_at asc;
$$;

grant execute on function public.tournament_participants(uuid) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Register the caller. Refuses: signed out, suspended, not published, registration closed,
-- full, already registered. Re-registering after a withdrawal is allowed while it is open.
-- ---------------------------------------------------------------------------
create or replace function public.register_for_tournament(p_tournament_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  t public.tournaments;
  existing text;
  taken integer;
begin
  if auth.uid() is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  if public.is_suspended(auth.uid()) then
    raise exception 'suspended accounts cannot register' using errcode = '42501';
  end if;
  select * into t from public.tournaments where id = p_tournament_id;
  if not found then
    raise exception 'no such tournament' using errcode = 'P0002';
  end if;
  if t.status <> 'published' then
    raise exception 'registration is closed' using errcode = '22023';
  end if;
  if now() < t.registration_opens_at then
    raise exception 'registration has not opened yet' using errcode = '22023';
  end if;
  if now() >= t.starts_at then
    raise exception 'registration is closed' using errcode = '22023';
  end if;

  select e.status into existing from public.tournament_entries e
  where e.tournament_id = p_tournament_id and e.user_id = auth.uid();
  if existing = 'registered' then
    return jsonb_build_object('status', 'registered', 'changed', false);
  end if;
  if existing = 'removed' then
    raise exception 'the organizer removed this entry' using errcode = '42501';
  end if;

  select count(*)::int into taken from public.tournament_entries e
  where e.tournament_id = p_tournament_id and e.status = 'registered';
  if taken >= t.max_players then
    raise exception 'tournament is full' using errcode = '22023';
  end if;

  insert into public.tournament_entries (tournament_id, user_id, status, registered_at, updated_at)
  values (p_tournament_id, auth.uid(), 'registered', now(), now())
  on conflict (tournament_id, user_id) do update
    set status = 'registered', registered_at = now(), updated_at = now();

  return jsonb_build_object('status', 'registered', 'changed', true);
end;
$$;

revoke all on function public.register_for_tournament(uuid) from public;
grant execute on function public.register_for_tournament(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Withdraw the caller. Before the start the player may leave on their own; after the start
-- only the organizer can change entries (published rule).
-- ---------------------------------------------------------------------------
create or replace function public.withdraw_from_tournament(p_tournament_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  t public.tournaments;
  existing text;
begin
  if auth.uid() is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  select * into t from public.tournaments where id = p_tournament_id;
  if not found then
    raise exception 'no such tournament' using errcode = 'P0002';
  end if;
  select e.status into existing from public.tournament_entries e
  where e.tournament_id = p_tournament_id and e.user_id = auth.uid();
  if existing is null or existing <> 'registered' then
    raise exception 'you are not registered' using errcode = '22023';
  end if;
  if t.status <> 'published' or now() >= t.starts_at then
    raise exception 'the tournament has started; ask the organizer to remove you' using errcode = '22023';
  end if;

  update public.tournament_entries
    set status = 'withdrawn', updated_at = now()
    where tournament_id = p_tournament_id and user_id = auth.uid();

  return jsonb_build_object('status', 'withdrawn', 'changed', true);
end;
$$;

revoke all on function public.withdraw_from_tournament(uuid) from public;
grant execute on function public.withdraw_from_tournament(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Cancel a tournament. The creator or any owner/admin. Cancelling keeps the record.
-- ---------------------------------------------------------------------------
create or replace function public.cancel_tournament(p_tournament_id uuid, p_reason text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  t public.tournaments;
begin
  if auth.uid() is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  select * into t from public.tournaments where id = p_tournament_id;
  if not found then
    raise exception 'no such tournament' using errcode = 'P0002';
  end if;
  if not (t.created_by = auth.uid() or public.can_organize_tournaments()) then
    raise exception 'only the organizer can cancel this tournament' using errcode = '42501';
  end if;
  if t.status in ('finished', 'canceled') then
    raise exception 'this tournament is already closed' using errcode = '22023';
  end if;

  update public.tournaments
    set status = 'canceled', cancel_reason = nullif(btrim(coalesce(p_reason, '')), ''), updated_at = now()
    where id = p_tournament_id;

  insert into public.audit_log (actor_id, action, detail)
  values (auth.uid(), 'tournament.cancel', jsonb_build_object('tournament', p_tournament_id, 'reason', p_reason));

  return jsonb_build_object('status', 'canceled');
end;
$$;

revoke all on function public.cancel_tournament(uuid, text) from public;
grant execute on function public.cancel_tournament(uuid, text) to authenticated;
