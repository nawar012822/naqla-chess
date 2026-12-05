-- Private friendly tournaments (spec 5.13, بطولات ودية خاصة).
-- tournaments.visibility ('public' | 'private') plus a unique invite_code, required for private rows.
-- Read rules: can_see_tournament() is the single place that decides - public, or you created it,
-- or you are registered in it - and both the table policies and tournament_list use it, so a private
-- tournament never leaks into a public tab, a direct select or a detail call. tournament_list gains a
-- 'mine' scope for the creator's own list, and tournament_by_code / join_tournament_by_code are the
-- only way in from a shared code.

alter table public.tournaments add column if not exists visibility text not null default 'public';
alter table public.tournaments add column if not exists invite_code text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'tournaments_visibility_check') then
    alter table public.tournaments add constraint tournaments_visibility_check check (visibility in ('public','private'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'tournaments_invite_code_key') then
    alter table public.tournaments add constraint tournaments_invite_code_key unique (invite_code);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'tournaments_private_needs_code') then
    alter table public.tournaments add constraint tournaments_private_needs_code check (visibility = 'public' or invite_code is not null);
  end if;
end $$;

-- table-level read rules: a private tournament is invisible unless you created it or play in it
drop policy if exists "tournaments are readable by anyone" on public.tournaments;
create policy "tournaments are readable by anyone" on public.tournaments for select using (
  visibility = 'public'
  or created_by = auth.uid()
  or exists (select 1 from public.tournament_entries e where e.tournament_id = tournaments.id and e.user_id = auth.uid())
);
drop policy if exists "tournament entries are readable by anyone" on public.tournament_entries;
create policy "tournament entries are readable by anyone" on public.tournament_entries for select using (
  exists (
    select 1 from public.tournaments t
    where t.id = tournament_entries.tournament_id
      and (t.visibility = 'public' or t.created_by = auth.uid()
           or exists (select 1 from public.tournament_entries e2 where e2.tournament_id = t.id and e2.user_id = auth.uid()))
  )
);
drop function if exists public.tournament_list(text, integer, timestamptz);
create or replace function public.tournament_list(p_scope text default 'all', p_limit integer default 50, p_before timestamptz default null)
returns table(id uuid, name text, description text, format text, time_control text, max_players integer,
              rounds_planned integer, registration_opens_at timestamptz, starts_at timestamptz, status text,
              cancel_reason text, players integer, my_entry text, can_manage boolean, created_at timestamptz,
              visibility text, invite_code text)
language sql stable security definer set search_path = public as $$
  select
    t.id, t.name, t.description, t.format, t.time_control, t.max_players, t.rounds_planned,
    t.registration_opens_at, t.starts_at, t.status, t.cancel_reason,
    (select count(*)::int from public.tournament_entries e where e.tournament_id = t.id and e.status = 'registered') as players,
    (select e.status from public.tournament_entries e where e.tournament_id = t.id and e.user_id = auth.uid()) as my_entry,
    (auth.uid() is not null and (t.created_by = auth.uid() or public.can_organize_tournaments())) as can_manage,
    t.created_at,
    t.visibility,
    case when t.created_by = auth.uid() then t.invite_code end as invite_code
  from public.tournaments t
  where case coalesce(p_scope, 'all')
      when 'upcoming' then t.status = 'published' and now() < t.registration_opens_at
      when 'open' then t.status = 'published' and now() >= t.registration_opens_at and now() < t.starts_at
      when 'running' then t.status = 'running'
      when 'past' then t.status in ('finished', 'canceled')
      when 'mine' then t.created_by = auth.uid()
      when 'all' then true
      else false
    end
    and (t.visibility = 'public'
         or t.created_by = auth.uid()
         or exists (select 1 from public.tournament_entries e where e.tournament_id = t.id and e.user_id = auth.uid()))
    and (p_before is null or t.created_at < p_before)
  order by
    case when t.status = 'published' then 0 when t.status = 'running' then 1 else 2 end,
    case when t.status in ('finished', 'canceled') then t.starts_at end desc nulls last,
    t.starts_at asc
  limit greatest(1, least(coalesce(p_limit, 50), 100));
$$;

create or replace function public.tournament_by_code(p_code text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if auth.uid() is null then raise exception 'sign in first' using errcode = '42501'; end if;
  select id into v_id from public.tournaments
  where upper(btrim(coalesce(p_code, ''))) = invite_code and visibility = 'private';
  if v_id is null then raise exception 'code not found' using errcode = 'P0002'; end if;
  return v_id;
end $$;

create or replace function public.join_tournament_by_code(p_code text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_status text;
begin
  v_id := public.tournament_by_code(p_code);
  select status into v_status from public.tournaments where id = v_id;
  if v_status <> 'published' then raise exception 'registration is closed' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.tournament_entries where tournament_id = v_id and user_id = auth.uid() and status = 'registered') then
    perform public.register_for_tournament(v_id);
  end if;
  return v_id;
end $$;
drop function if exists public.create_tournament(text,text,text,integer,timestamptz,integer,text,timestamptz);
create or replace function public.create_tournament(p_name text, p_format text, p_time_control text, p_max_players integer, p_starts_at timestamptz, p_rounds integer default null, p_description text default null, p_registration_opens_at timestamptz default null, p_visibility text default 'public')
returns jsonb language plpgsql security definer set search_path = public as $$

declare
  new_id uuid;
  v_code text;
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
  if coalesce(p_visibility, 'public') not in ('public', 'private') then
    raise exception 'unknown visibility: %', p_visibility using errcode = '22023';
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

  insert into public.tournaments (name, description, format, time_control, max_players, rounds_planned, registration_opens_at, starts_at, created_by, visibility, invite_code)
  values (clean_name, nullif(btrim(coalesce(p_description, '')), ''), p_format, clean_time, p_max_players, planned, opens_at, p_starts_at, auth.uid(),
          coalesce(p_visibility, 'public'),
          case when coalesce(p_visibility, 'public') = 'private'
               then upper(substr(md5(random()::text || clock_timestamp()::text), 1, 8)) end)
  returning id, invite_code into new_id, v_code;

  insert into public.audit_log (actor_id, action, detail)
  values (auth.uid(), 'tournament.create', jsonb_build_object('tournament', new_id, 'name', clean_name, 'format', p_format));

  return jsonb_build_object('id', new_id, 'visibility', coalesce(p_visibility, 'public'), 'invite_code', v_code);
end;
$$;
create or replace function public.tournament_detail(p_tournament_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$

declare
  t public.tournaments;
  result jsonb;
begin
  select * into t from public.tournaments where id = p_tournament_id;
  if not found then
    return null;
  end if;
  if t.visibility = 'private'
     and t.created_by is distinct from auth.uid()
     and not exists (select 1 from public.tournament_entries e where e.tournament_id = t.id and e.user_id = auth.uid()) then
    return null;
  end if;
  select jsonb_build_object(
    'tournament', jsonb_build_object(
      'id', t.id, 'name', t.name, 'description', t.description, 'format', t.format,
      'time_control', t.time_control, 'max_players', t.max_players, 'rounds_planned', t.rounds_planned,
      'registration_opens_at', t.registration_opens_at, 'starts_at', t.starts_at, 'status', t.status,
      'cancel_reason', t.cancel_reason,
      'visibility', t.visibility,
      'invite_code', case when t.created_by = auth.uid() then t.invite_code end,
      'players', (select count(*)::int from public.tournament_entries e where e.tournament_id = t.id and e.status = 'registered'),
      'my_entry', (select e.status from public.tournament_entries e where e.tournament_id = t.id and e.user_id = auth.uid()),
      'can_manage', (auth.uid() is not null and (t.created_by = auth.uid() or public.can_organize_tournaments()))
    ),
    'rounds', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', r.id, 'round_no', r.round_no, 'status', r.status,
        'pairings', coalesce((
          select jsonb_agg(jsonb_build_object(
            'id', b.id, 'board_no', b.board_no,
            'white_id', b.white_id, 'black_id', b.black_id,
            'white_name', (select coalesce(nullif(btrim(pr.display_name), ''), 'لاعب') from public.profiles pr where pr.id = b.white_id),
            'black_name', (select coalesce(nullif(btrim(pr.display_name), ''), 'لاعب') from public.profiles pr where pr.id = b.black_id),
            'result', b.result, 'result_status', b.result_status,
            'reported_by', b.reported_by, 'confirmed_by', b.confirmed_by
          ) order by b.board_no)
          from public.tournament_pairings b where b.round_id = r.id
        ), '[]'::jsonb)
      ) order by r.round_no)
      from public.tournament_rounds r where r.tournament_id = t.id
    ), '[]'::jsonb),
    'standings', coalesce((
      select jsonb_agg(jsonb_build_object(
        'user_id', s.user_id, 'display_name', s.display_name, 'played', s.played,
        'wins', s.wins, 'draws', s.draws, 'losses', s.losses,
        'points', s.points, 'buchholz', s.buchholz, 'rank', s."rank", 'is_champion', s.is_champion, 'is_qualified', s.is_qualified
      ) order by s."rank")
      from public.tournament_standings(t.id) s
    ), '[]'::jsonb)
  ) into result;
  return result;
end;
$$;
create or replace function public.can_see_tournament(p_tournament uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.tournaments t
    where t.id = p_tournament
      and (t.visibility = 'public'
           or t.created_by = auth.uid()
           or exists (select 1 from public.tournament_entries e where e.tournament_id = t.id and e.user_id = auth.uid()))
  );
$$;
drop policy if exists "tournaments are readable by anyone" on public.tournaments;
create policy "tournaments are readable by anyone" on public.tournaments for select
  using (public.can_see_tournament(id));
drop policy if exists "tournament entries are readable by anyone" on public.tournament_entries;
create policy "tournament entries are readable by anyone" on public.tournament_entries for select
  using (public.can_see_tournament(tournament_id));
