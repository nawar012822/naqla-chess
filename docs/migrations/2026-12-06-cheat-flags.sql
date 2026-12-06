-- Cheating patterns: three signals for a person to look at. Nothing here bans anyone.
--
-- Design rule, and the reason this file is small: every flag has to be explainable to the player
-- it names. Each row carries the numbers that produced it, so an admin can answer "why was I
-- flagged?" with a sentence. A signal that cannot be explained that way does not belong here.
--
-- What this catches: lazy cheats. Someone who varies their timing and plays at human speed is not
-- caught by any of these three. Engine-correlation analysis would be the real thing, and it is not
-- here: the site does not store per-move engine evaluations server-side, so there is nothing to
-- correlate yet.
--
-- Three signals:
--   1. uniform_timing        - moves that arrive at nearly the same speed, every time
--   2. results_vs_rating     - a short run of results far outside what the ratings predict
--   3. closed_loop_pairings  - most of a player's games against one opponent
--
-- Reads are staff-only through admin_cheat_flags(); decisions are written only through
-- admin_cheat_flag_decide(), and the decision then shows on the same row next time.

create table if not exists public.cheat_reviews (
  id bigint generated always as identity primary key,
  player_id uuid not null references auth.users (id) on delete cascade,
  signal text not null check (signal in ('uniform_timing', 'results_vs_rating', 'closed_loop_pairings')),
  decision text not null check (decision in ('no_action', 'warned', 'banned')),
  note text check (note is null or length(note) <= 500),
  decided_by uuid references auth.users (id) on delete set null,
  decided_at timestamptz not null default now(),
  unique (player_id, signal)
);

create index if not exists cheat_reviews_player_idx on public.cheat_reviews (player_id, decided_at desc);

alter table public.cheat_reviews enable row level security;

-- Staff may read the decisions; nobody writes a row except through the function below, so a
-- decision always carries who made it and when.
drop policy if exists cheat_reviews_staff_read on public.cheat_reviews;
create policy cheat_reviews_staff_read on public.cheat_reviews
  for select to authenticated using (public.has_role(array['owner', 'admin', 'moderator']));

revoke all on public.cheat_reviews from anon, authenticated;
grant select on public.cheat_reviews to authenticated;

create or replace function public.admin_cheat_flags()
returns table (
  player_id uuid,
  display_name text,
  signal text,
  games integer,
  moves integer,
  mean_ms numeric,
  spread_ms numeric,
  score numeric,
  expected numeric,
  opponent_gap numeric,
  top_opponent_games integer,
  top_opponent_name text,
  decision text,
  decided_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.has_role(array['owner', 'admin', 'moderator']) then
    raise exception 'staff only' using errcode = '42501';
  end if;

  return query
  with recent as (
    select g.id, g.white_id, g.black_id, g.result, g.rated, g.time_category
    from public.online_games g
    where g.status = 'finished'
      and g.result is not null
      and g.created_at > now() - interval '30 days'
      and g.white_id is not null
      and g.black_id is not null
  ),
  -- 1. Uniform timing: how much the gap since the previous ply, excluding the opponent's thinking time vary.
  gaps as (
    select
      case when mv.color = 'w' then g.white_id else g.black_id end as player_id,
      mv.game_id,
      extract(epoch from (mv.played_at - lag(mv.played_at) over (partition by mv.game_id order by mv.ply))) * 1000 as gap_ms
    from public.online_moves mv
    join public.online_games g on g.id = mv.game_id
    where g.created_at > now() - interval '30 days'
  ),
  timing as (
    select gp.player_id,
           count(*)::int as moves,
           count(distinct gp.game_id)::int as games,
           round(avg(gp.gap_ms), 0) as mean_ms,
           round(stddev_pop(gp.gap_ms), 0) as spread_ms
    from gaps gp
    where gp.gap_ms is not null and gp.gap_ms between 100 and 600000
    group by gp.player_id
  ),
  -- 2. Results against what the ratings predicted, using the ratings held today.
  rated as (
    select g.id, g.white_id, g.black_id, g.result,
           coalesce(rw.rating, 1200) as white_rating,
           coalesce(rb.rating, 1200) as black_rating
    from recent g
    left join public.user_ratings rw on rw.user_id = g.white_id and rw.category = g.time_category
    left join public.user_ratings rb on rb.user_id = g.black_id and rb.category = g.time_category
    where g.rated
  ),
  sides as (
    select white_id as player_id, white_rating as own, black_rating as opponent,
           case when result = 'white' then 1.0 when result = 'draw' then 0.5 else 0.0 end as points,
           1.0 / (1.0 + power(10.0, (black_rating - white_rating) / 400.0)) as expected
    from rated
    union all
    select black_id, black_rating, white_rating,
           case when result = 'black' then 1.0 when result = 'draw' then 0.5 else 0.0 end,
           1.0 / (1.0 + power(10.0, (white_rating - black_rating) / 400.0))
    from rated
  ),
  scored as (
    select sd.player_id,
           count(*)::int as games,
           round(sum(sd.points), 1) as score,
           round(sum(sd.expected), 1) as expected,
           round(avg(sd.opponent - sd.own), 0) as opponent_gap
    from sides sd
    group by sd.player_id
  ),
  -- 3. Closed-loop pairings: how much of a player's activity is one opponent.
  pairs as (
    select pp.player_id, pp.opponent_id, count(*)::int as games
    from (
      select r.white_id as player_id, r.black_id as opponent_id from recent r
      union all
      select r.black_id, r.white_id from recent r
    ) pp
    group by pp.player_id, pp.opponent_id
  ),
  loops as (
    select pr.player_id,
           max(pr.games)::int as top_games,
           sum(pr.games)::int as total_games,
           (array_agg(pr.opponent_id order by pr.games desc, pr.opponent_id))[1] as top_opponent
    from pairs pr
    group by pr.player_id
  ),
  flags as (
    select t.player_id, 'uniform_timing'::text as signal,
           t.games, t.moves, t.mean_ms, t.spread_ms,
           null::numeric as score, null::numeric as expected, null::numeric as opponent_gap,
           null::int as top_games, null::uuid as top_opponent
    from timing t
    where t.moves >= 40 and t.games >= 3 and t.spread_ms < 150 and t.mean_ms between 200 and 10000

    union all

    select s.player_id, 'results_vs_rating',
           s.games, null::int, null::numeric, null::numeric,
           s.score, s.expected, s.opponent_gap,
           null::int, null::uuid
    from scored s
    where s.games >= 10 and s.score / s.games >= 0.8 and s.score - s.expected >= 3.0

    union all

    select l.player_id, 'closed_loop_pairings',
           l.total_games, null::int, null::numeric, null::numeric,
           null::numeric, null::numeric, null::numeric,
           l.top_games, l.top_opponent
    from loops l
    where l.top_games >= 8 and l.top_games >= 0.6 * l.total_games
  )
  select f.player_id,
         coalesce(nullif(p.display_name, ''), nullif(p.handle, ''), '(no name)') as display_name,
         f.signal,
         f.games,
         f.moves,
         f.mean_ms,
         f.spread_ms,
         f.score,
         f.expected,
         f.opponent_gap,
         f.top_games,
         coalesce(nullif(op.display_name, ''), nullif(op.handle, ''), '(no name)') as top_opponent_name,
         r.decision,
         r.decided_at
  from flags f
  left join public.profiles p on p.id = f.player_id
  left join public.profiles op on op.id = f.top_opponent
  left join public.cheat_reviews r on r.player_id = f.player_id and r.signal = f.signal
  order by r.decision nulls first, f.signal, f.player_id;
end $$;

revoke all on function public.admin_cheat_flags() from public;
grant execute on function public.admin_cheat_flags() to authenticated;

create or replace function public.admin_cheat_flag_decide(
  p_player uuid,
  p_signal text,
  p_decision text,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare saved public.cheat_reviews;
begin
  if not public.has_role(array['owner', 'admin', 'moderator']) then
    raise exception 'staff only' using errcode = '42501';
  end if;
  if p_decision not in ('no_action', 'warned', 'banned') then
    raise exception 'unknown decision: %', p_decision using errcode = '22023';
  end if;
  if p_signal not in ('uniform_timing', 'results_vs_rating', 'closed_loop_pairings') then
    raise exception 'unknown signal: %', p_signal using errcode = '22023';
  end if;
  if p_note is not null and length(p_note) > 500 then
    raise exception 'note is too long' using errcode = '22023';
  end if;

  insert into public.cheat_reviews (player_id, signal, decision, note, decided_by)
  values (p_player, p_signal, p_decision, p_note, auth.uid())
  on conflict (player_id, signal) do update
    set decision = excluded.decision,
        note = excluded.note,
        decided_by = excluded.decided_by,
        decided_at = now()
  returning * into saved;

  return jsonb_build_object(
    'player_id', saved.player_id,
    'signal', saved.signal,
    'decision', saved.decision,
    'decided_at', saved.decided_at
  );
end $$;

revoke all on function public.admin_cheat_flag_decide(uuid, text, text, text) from public;
grant execute on function public.admin_cheat_flag_decide(uuid, text, text, text) to authenticated;
