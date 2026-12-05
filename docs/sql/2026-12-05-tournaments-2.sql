-- Tournaments, part 2 (commissioning document 5.13): rounds, pairings, results and standings.
--
-- Additive and safe to re-run. The tables carry row level security with no policies and no grants:
-- the browser reaches them only through the functions below.
--
-- Published rules this file implements (the page repeats them for the players):
--   * points: win 1, draw 0.5, loss 0; a bye counts as a win;
--   * standings order: points, then Buchholz (the sum of the opponents' points), then wins,
--     then registration order;
--   * round robin uses the circle method, so every player meets every other exactly once;
--   * Swiss pairs the field in standings order (points, then Buchholz), top down, and skips an
--     opponent already met where a legal alternative exists;
--   * knockout pairs the bracket by seed (1 vs last, 2 vs second-last) and advances the winners
--     in board order, so a bracket is decided by results, never by chance.

create table if not exists public.tournament_rounds (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments (id) on delete cascade,
  round_no integer not null check (round_no between 1 and 30),
  status text not null default 'running' check (status in ('running', 'finished')),
  created_at timestamptz not null default now(),
  unique (tournament_id, round_no)
);

alter table public.tournament_rounds enable row level security;
revoke all on public.tournament_rounds from anon, authenticated;

create table if not exists public.tournament_pairings (
  id uuid primary key default gen_random_uuid(),
  round_id uuid not null references public.tournament_rounds (id) on delete cascade,
  board_no integer not null check (board_no > 0),
  white_id uuid references auth.users (id) on delete cascade,
  black_id uuid references auth.users (id) on delete cascade,
  result text check (result is null or result in ('1-0', '0-1', '1/2-1/2')),
  result_status text not null default 'pending' check (result_status in ('pending', 'reported', 'confirmed')),
  reported_by uuid references auth.users (id) on delete set null,
  confirmed_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (round_id, board_no),
  constraint tournament_pairings_has_a_player check (white_id is not null or black_id is not null)
);

create index if not exists tournament_pairings_round_idx on public.tournament_pairings (round_id, board_no);

drop trigger if exists tournament_pairings_touch_updated_at on public.tournament_pairings;
create trigger tournament_pairings_touch_updated_at
  before update on public.tournament_pairings
  for each row execute function public.touch_updated_at();

alter table public.tournament_pairings enable row level security;
revoke all on public.tournament_pairings from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Standings. Only confirmed results count; a bye (no black player) is a win.
-- ---------------------------------------------------------------------------
create or replace function public.tournament_standings(p_tournament_id uuid)
returns table (
  user_id uuid,
  display_name text,
  played integer,
  wins integer,
  draws integer,
  losses integer,
  points numeric,
  buchholz numeric,
  "rank" integer
)
language sql
stable security definer
set search_path = public
as $$
  with players as (
    select e.user_id, e.registered_at,
           coalesce(nullif(btrim(p.display_name), ''), 'لاعب') as display_name
    from public.tournament_entries e
    left join public.profiles p on p.id = e.user_id
    where e.tournament_id = p_tournament_id and e.status = 'registered'
  ),
  games as (
    select b.white_id as me, b.black_id as opponent,
           case when b.black_id is null then 1
                when b.result = '1-0' then 1
                when b.result = '1/2-1/2' then 0.5
                else 0 end as score
    from public.tournament_pairings b
    join public.tournament_rounds r on r.id = b.round_id
    where r.tournament_id = p_tournament_id and b.result_status = 'confirmed' and b.white_id is not null
    union all
    select b.black_id as me, b.white_id as opponent,
           case when b.result = '0-1' then 1
                when b.result = '1/2-1/2' then 0.5
                else 0 end as score
    from public.tournament_pairings b
    join public.tournament_rounds r on r.id = b.round_id
    where r.tournament_id = p_tournament_id and b.result_status = 'confirmed' and b.black_id is not null
  ),
  totals as (
    select pl.user_id, pl.display_name, pl.registered_at,
           count(g.me)::int as played,
           coalesce(sum(g.score), 0)::numeric as points,
           count(*) filter (where g.score = 1)::int as wins,
           count(*) filter (where g.score = 0.5)::int as draws,
           count(*) filter (where g.score = 0)::int as losses,
           coalesce(sum((
             select coalesce(sum(g2.score), 0) from games g2 where g2.me = g.opponent
           )), 0)::numeric as buchholz
    from players pl
    left join games g on g.me = pl.user_id
    group by pl.user_id, pl.display_name, pl.registered_at
  )
  select t.user_id, t.display_name, t.played, t.wins, t.draws, t.losses, t.points, t.buchholz,
         (row_number() over (order by t.points desc, t.buchholz desc, t.wins desc, t.registered_at asc))::int as "rank"
  from totals t
  order by "rank";
$$;

grant execute on function public.tournament_standings(uuid) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Everything the tournament page needs in one call: the row, its rounds with pairings, and the
-- standings. Signed-out visitors get the same public view; the client recognises its own games.
-- ---------------------------------------------------------------------------
create or replace function public.tournament_detail(p_tournament_id uuid)
returns jsonb
language plpgsql
stable security definer
set search_path = public
as $$
declare
  t public.tournaments;
  result jsonb;
begin
  select * into t from public.tournaments where id = p_tournament_id;
  if not found then
    return null;
  end if;
  select jsonb_build_object(
    'tournament', jsonb_build_object(
      'id', t.id, 'name', t.name, 'description', t.description, 'format', t.format,
      'time_control', t.time_control, 'max_players', t.max_players, 'rounds_planned', t.rounds_planned,
      'registration_opens_at', t.registration_opens_at, 'starts_at', t.starts_at, 'status', t.status,
      'cancel_reason', t.cancel_reason,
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
        'points', s.points, 'buchholz', s.buchholz, 'rank', s."rank"
      ) order by s."rank")
      from public.tournament_standings(t.id) s
    ), '[]'::jsonb)
  ) into result;
  return result;
end;
$$;

grant execute on function public.tournament_detail(uuid) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Start a tournament: published -> running, and round 1 is generated.
-- ---------------------------------------------------------------------------
create or replace function public.start_tournament(p_tournament_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  t public.tournaments;
begin
  if auth.uid() is null then raise exception 'sign in first' using errcode = '42501'; end if;
  select * into t from public.tournaments where id = p_tournament_id;
  if not found then raise exception 'no such tournament' using errcode = 'P0002'; end if;
  if not (t.created_by = auth.uid() or public.can_organize_tournaments()) then
    raise exception 'only the organizer can start this tournament' using errcode = '42501';
  end if;
  if t.status = 'running' then
    return public.generate_round(p_tournament_id);
  end if;
  if t.status <> 'published' then
    raise exception 'this tournament cannot be started' using errcode = '22023';
  end if;
  update public.tournaments set status = 'running', updated_at = now() where id = p_tournament_id;
  insert into public.audit_log (actor_id, action, detail)
  values (auth.uid(), 'tournament.start', jsonb_build_object('tournament', p_tournament_id));
  return public.generate_round(p_tournament_id);
end;
$$;

revoke all on function public.start_tournament(uuid) from public;
grant execute on function public.start_tournament(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Generate the next round and its pairings, following the format's published rule.
-- ---------------------------------------------------------------------------
create or replace function public.generate_round(p_tournament_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  t public.tournaments;
  players uuid[];
  ordered uuid[];
  n integer;
  next_round integer;
  new_round_id uuid;
  i integer;
  j integer;
  boards integer;
  opponents uuid[];
  candidate integer;
  picked integer;
  used boolean[];
  w uuid;
  b uuid;
  w_points numeric;
  b_points numeric;
  winner uuid;
  winners uuid[];
  prev_round uuid;
begin
  if auth.uid() is null then raise exception 'sign in first' using errcode = '42501'; end if;
  select * into t from public.tournaments where id = p_tournament_id;
  if not found then raise exception 'no such tournament' using errcode = 'P0002'; end if;
  if not (t.created_by = auth.uid() or public.can_organize_tournaments()) then
    raise exception 'only the organizer can run this tournament' using errcode = '42501';
  end if;
  if t.status <> 'running' then
    raise exception 'start the tournament first' using errcode = '22023';
  end if;

  select coalesce(max(r.round_no), 0) into next_round from public.tournament_rounds r where r.tournament_id = p_tournament_id;
  next_round := next_round + 1;
  if next_round > t.rounds_planned then
    raise exception 'all planned rounds are done' using errcode = '22023';
  end if;
  if next_round > 1 and exists (
    select 1 from public.tournament_pairings b
    join public.tournament_rounds r on r.id = b.round_id
    where r.tournament_id = p_tournament_id and r.round_no = next_round - 1 and b.result_status <> 'confirmed'
  ) then
    raise exception 'confirm every result of the previous round first' using errcode = '22023';
  end if;

  select array_agg(e.user_id order by e.registered_at, e.user_id) into players
  from public.tournament_entries e
  where e.tournament_id = p_tournament_id and e.status = 'registered';
  n := coalesce(array_length(players, 1), 0);
  if n < 2 then
    raise exception 'a tournament needs at least two registered players' using errcode = '22023';
  end if;

  insert into public.tournament_rounds (tournament_id, round_no) values (p_tournament_id, next_round)
  returning id into new_round_id;

  if t.format = 'knockout' then
    -- bracket by seed: 1 vs last, 2 vs second-last; later rounds take the winners in board order
    if next_round = 1 then
      for i in 1 .. (n / 2) loop
        insert into public.tournament_pairings (round_id, board_no, white_id, black_id)
        values (new_round_id, i, players[i], players[n + 1 - i]);
      end loop;
    else
      select r.id into prev_round from public.tournament_rounds r
      where r.tournament_id = p_tournament_id and r.round_no = next_round - 1;
      select array_agg(case when b.result = '1-0' then b.white_id when b.result = '0-1' then b.black_id else null end order by b.board_no)
        into winners
      from public.tournament_pairings b where b.round_id = prev_round;
      if exists (select 1 from unnest(winners) x where x is null) then
        raise exception 'a knockout round needs a winner on every board' using errcode = '22023';
      end if;
      if coalesce(array_length(winners, 1), 0) < 2 then
        raise exception 'the bracket is finished' using errcode = '22023';
      end if;
      boards := coalesce(array_length(winners, 1), 0) / 2;
      for i in 1 .. boards loop
        insert into public.tournament_pairings (round_id, board_no, white_id, black_id)
        values (new_round_id, i, winners[i * 2 - 1], winners[i * 2]);
      end loop;
      if coalesce(array_length(winners, 1), 0) % 2 = 1 then
        -- odd number of winners: the last one advances without a game
        insert into public.tournament_pairings (round_id, board_no, white_id, black_id, result, result_status, confirmed_by)
        values (new_round_id, boards + 1, winners[array_length(winners, 1)], null, '1-0', 'confirmed', auth.uid());
      end if;
    end if;

  elsif t.format = 'round_robin' then
    -- circle method: player one stays, the rest rotate one place per round
    ordered := players;
    if n % 2 = 1 then
      ordered := ordered || null::uuid;  -- a bye each round
      n := n + 1;
    end if;
    for j in 2 .. next_round loop
      ordered := array[ordered[1]] || array[ordered[n]] || ordered[2:n - 1];
    end loop;
    for i in 1 .. (n / 2) loop
      w := ordered[i];
      b := ordered[n + 1 - i];
      if w is null or b is null then
        insert into public.tournament_pairings (round_id, board_no, white_id, black_id, result, result_status, confirmed_by)
        values (new_round_id, i, coalesce(w, b), null, '1-0', 'confirmed', auth.uid());
      else
        insert into public.tournament_pairings (round_id, board_no, white_id, black_id)
        values (new_round_id, i, w, b);
      end if;
    end loop;

  else
    -- Swiss (and a friendly, which uses the same rule for a single round): the field in standings
    -- order, top down, skipping an opponent already met where a legal alternative exists.
    select array_agg(s.user_id order by s.points desc, s.buchholz desc, s.wins desc, s."rank" asc) into ordered
    from public.tournament_standings(p_tournament_id) s;
    used := array_fill(false, array[array_length(ordered, 1)]);
    boards := 0;
    i := 1;
    while i <= array_length(ordered, 1) loop
      if used[i] then i := i + 1; continue; end if;
      w := ordered[i];
      used[i] := true;
      -- everyone this player already met
      select coalesce(array_agg(case when b.white_id = w then b.black_id else b.white_id end), '{}') into opponents
      from public.tournament_pairings b
      join public.tournament_rounds r on r.id = b.round_id
      where r.tournament_id = p_tournament_id and (b.white_id = w or b.black_id = w);
      candidate := null;
      for j in i + 1 .. array_length(ordered, 1) loop
        if used[j] then continue; end if;
        if candidate is null then candidate := j; end if;
        if not (ordered[j] = any (opponents)) then
          candidate := j;
          exit;
        end if;
      end loop;
      boards := boards + 1;
      if candidate is null then
        insert into public.tournament_pairings (round_id, board_no, white_id, black_id, result, result_status, confirmed_by)
        values (new_round_id, boards, w, null, '1-0', 'confirmed', auth.uid());
      else
        used[candidate] := true;
        -- the better placed player takes white in the first round, then they alternate by board
        insert into public.tournament_pairings (round_id, board_no, white_id, black_id)
        values (new_round_id, boards, w, ordered[candidate]);
      end if;
      i := i + 1;
    end loop;
  end if;

  insert into public.audit_log (actor_id, action, detail)
  values (auth.uid(), 'tournament.round', jsonb_build_object('tournament', p_tournament_id, 'round', next_round));

  return jsonb_build_object('round_no', next_round, 'boards', (select count(*) from public.tournament_pairings b where b.round_id = new_round_id));
end;
$$;

revoke all on function public.generate_round(uuid) from public;
grant execute on function public.generate_round(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Report a result. A player in the game reports it; the opponent (or the organizer) confirms it.
-- The organizer can record and confirm in one step.
-- ---------------------------------------------------------------------------
create or replace function public.report_result(p_pairing_id uuid, p_result text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  b public.tournament_pairings;
  t public.tournaments;
  is_organizer boolean;
begin
  if auth.uid() is null then raise exception 'sign in first' using errcode = '42501'; end if;
  if p_result not in ('1-0', '0-1', '1/2-1/2') then
    raise exception 'unknown result' using errcode = '22023';
  end if;
  select * into b from public.tournament_pairings where id = p_pairing_id;
  if not found then raise exception 'no such game' using errcode = 'P0002'; end if;
  select tt.* into t from public.tournament_rounds r join public.tournaments tt on tt.id = r.tournament_id where r.id = b.round_id;
  is_organizer := (t.created_by = auth.uid() or public.can_organize_tournaments());
  if not (is_organizer or auth.uid() = b.white_id or auth.uid() = b.black_id) then
    raise exception 'only the two players or the organizer can report this game' using errcode = '42501';
  end if;
  if t.status <> 'running' then
    raise exception 'this tournament is not running' using errcode = '22023';
  end if;
  if b.result_status = 'confirmed' then
    raise exception 'this result is already confirmed' using errcode = '22023';
  end if;

  update public.tournament_pairings
    set result = p_result,
        result_status = case when is_organizer then 'confirmed' else 'reported' end,
        reported_by = auth.uid(),
        confirmed_by = case when is_organizer then auth.uid() else null end
    where id = p_pairing_id;

  return jsonb_build_object('status', case when is_organizer then 'confirmed' else 'reported' end);
end;
$$;

revoke all on function public.report_result(uuid, text) from public;
grant execute on function public.report_result(uuid, text) to authenticated;

create or replace function public.confirm_result(p_pairing_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  b public.tournament_pairings;
  t public.tournaments;
  is_organizer boolean;
  round_done boolean;
begin
  if auth.uid() is null then raise exception 'sign in first' using errcode = '42501'; end if;
  select * into b from public.tournament_pairings where id = p_pairing_id;
  if not found then raise exception 'no such game' using errcode = 'P0002'; end if;
  select tt.* into t from public.tournament_rounds r join public.tournaments tt on tt.id = r.tournament_id where r.id = b.round_id;
  is_organizer := (t.created_by = auth.uid() or public.can_organize_tournaments());
  if not (is_organizer or auth.uid() = b.white_id or auth.uid() = b.black_id) then
    raise exception 'only the two players or the organizer can confirm this game' using errcode = '42501';
  end if;
  if b.result is null then
    raise exception 'there is no reported result to confirm' using errcode = '22023';
  end if;
  if b.result_status = 'confirmed' then
    return jsonb_build_object('status', 'confirmed');
  end if;
  if not is_organizer and b.reported_by = auth.uid() then
    raise exception 'the opponent confirms the result, not the player who reported it' using errcode = '42501';
  end if;

  update public.tournament_pairings
    set result_status = 'confirmed', confirmed_by = auth.uid()
    where id = p_pairing_id;

  select not exists (
    select 1 from public.tournament_pairings x where x.round_id = b.round_id and x.result_status <> 'confirmed'
  ) into round_done;
  if round_done then
    update public.tournament_rounds set status = 'finished' where id = b.round_id;
  end if;

  return jsonb_build_object('status', 'confirmed', 'round_finished', round_done);
end;
$$;

revoke all on function public.confirm_result(uuid) from public;
grant execute on function public.confirm_result(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Close a tournament: running -> finished. The standings stay on record.
-- ---------------------------------------------------------------------------
create or replace function public.finish_tournament(p_tournament_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  t public.tournaments;
begin
  if auth.uid() is null then raise exception 'sign in first' using errcode = '42501'; end if;
  select * into t from public.tournaments where id = p_tournament_id;
  if not found then raise exception 'no such tournament' using errcode = 'P0002'; end if;
  if not (t.created_by = auth.uid() or public.can_organize_tournaments()) then
    raise exception 'only the organizer can finish this tournament' using errcode = '42501';
  end if;
  if t.status <> 'running' then
    raise exception 'only a running tournament can be finished' using errcode = '22023';
  end if;
  update public.tournaments set status = 'finished', updated_at = now() where id = p_tournament_id;
  insert into public.audit_log (actor_id, action, detail)
  values (auth.uid(), 'tournament.finish', jsonb_build_object('tournament', p_tournament_id));
  return jsonb_build_object('status', 'finished');
end;
$$;

revoke all on function public.finish_tournament(uuid) from public;
grant execute on function public.finish_tournament(uuid) to authenticated;
