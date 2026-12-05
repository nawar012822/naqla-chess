-- NAQLA Chess 5.15: more achievements, every one granted from stored events.
--
-- Additive. It adds catalogue rows and replaces two existing functions with the same names and
-- signatures (refresh_my_achievements, my_activity_summary). The summary keeps every key the
-- deployed frontend already reads and only adds new ones, so the older build keeps working.
--
-- Rules kept here:
--   * nothing is granted by the browser: user_achievements still has no insert policy;
--   * a grant needs a stored row that proves it (finished games, puzzle progress, academy
--     markers, tournament standings), never a counter the client sends;
--   * calling refresh twice grants nothing the second time (primary key + on conflict);
--   * the notification comes from the existing notify_achievement trigger on user_achievements,
--     so it follows the person's notification settings;
--   * every source table is read inside its own block: a table that is not installed yet counts
--     as zero instead of failing the whole function.
--
-- Fix included: the old summary counted every academy marker that was not "quiz:" as a lesson.
-- The academy daily challenge stores "daily:YYYY-MM-DD" markers in the same array, so both
-- prefixes are excluded from the lesson count here.

insert into public.achievements (code, category, icon, sort_order) values
  ('first_win',          'games',      '♚', 11),
  ('wins_10',            'games',      '♚', 12),
  ('win_streak_3',       'games',      '♞', 13),
  ('win_streak_5',       'games',      '♞', 14),
  ('rating_up_100',      'rating',     '↑', 15),
  ('rating_1400',        'rating',     '↑', 16),
  ('rating_1600',        'rating',     '↑', 17),
  ('puzzles_10',         'puzzles',    '✦', 100),
  ('puzzles_50',         'puzzles',    '✦', 110),
  ('puzzles_200',        'puzzles',    '✦', 120),
  ('puzzle_streak_3',    'puzzles',    '☀', 130),
  ('puzzle_streak_7',    'puzzles',    '☀', 140),
  ('puzzle_streak_30',   'puzzles',    '☀', 150),
  ('puzzle_rating_1150', 'puzzles',    '★', 160),
  ('puzzle_rating_1600', 'puzzles',    '★', 170),
  ('daily_lesson_3',     'academy',    '☀', 180),
  ('daily_lesson_7',     'academy',    '☀', 190),
  ('quizzes_3',          'academy',    '★', 200),
  ('quizzes_5',          'academy',    '★', 210),
  ('tournament_podium',  'tournament', '♜', 220),
  ('tournament_winner',  'tournament', '♜', 230)
on conflict (code) do nothing;

-- A date from text, or null when the text is not a real calendar day.
create or replace function public.safe_date(p_text text)
returns date
language plpgsql
immutable
set search_path = public
as $$
begin
  return p_text::date;
exception when others then
  return null;
end;
$$;

revoke all on function public.safe_date(text) from public, anon;
grant execute on function public.safe_date(text) to authenticated;

-- ---------------------------------------------------------------------------
-- The longest run of consecutive days in a list of dates.
-- ---------------------------------------------------------------------------
create or replace function public.longest_day_run(p_days date[])
returns integer
language sql
immutable
set search_path = public
as $$
  select coalesce(max(run), 0)::int
  from (
    select count(*) as run
    from (
      select d, d - (row_number() over (order by d))::int as grp
      from (select distinct d from unnest(coalesce(p_days, '{}'::date[])) as d where d is not null) days
    ) numbered
    group by grp
  ) runs;
$$;

revoke all on function public.longest_day_run(date[]) from public, anon;
grant execute on function public.longest_day_run(date[]) to authenticated;

-- ---------------------------------------------------------------------------
-- achievement_facts: the one place the real counts are computed for a person.
-- Internal: not callable from the client, used by the two functions below.
-- ---------------------------------------------------------------------------
create or replace function public.achievement_facts(p_user uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  progress jsonb;
  lessons_count integer := 0;
  quiz_count integer := 0;
  academy_days date[] := '{}';
  tournaments_count integer := 0;
  active_days integer := 0;
  online_games_count integer := 0;
  wins_count integer := 0;
  best_win_streak integer := 0;
  rating_gain integer := 0;
  peak_rating integer := 0;
  puzzles_solved integer := 0;
  puzzle_rating integer := 0;
  puzzle_days date[] := '{}';
  podiums integer := 0;
  firsts integer := 0;
begin
  select coalesce(academy_progress, '[]'::jsonb) into progress from public.profiles where id = p_user;
  if progress is null or jsonb_typeof(progress) <> 'array' then
    progress := '[]'::jsonb;
  end if;

  select count(*) into lessons_count from jsonb_array_elements_text(progress) as v
    where v not like 'quiz:%' and v not like 'daily:%';
  select count(*) into quiz_count from jsonb_array_elements_text(progress) as v
    where v like 'quiz:%';
  select coalesce(array_agg(d), '{}'::date[]) into academy_days from (
    select public.safe_date(substr(v, 7)) as d
    from jsonb_array_elements_text(progress) as v
    where v ~ '^daily:[0-9]{4}-[0-9]{2}-[0-9]{2}$'
  ) parsed where d is not null;  -- an impossible date in a marker is skipped, never fatal

  select count(distinct day) into active_days from (
    select date_trunc('day', created_at) as day from public.reviews
      where owner_id = p_user and created_at > now() - interval '7 days'
    union
    select date_trunc('day', coalesce(played_at, created_at)) as day from public.games
      where owner_id = p_user and coalesce(played_at, created_at) > now() - interval '7 days'
  ) as days;

  begin
    select count(*) into tournaments_count from public.tournament_entries
      where user_id = p_user and status = 'registered';
  exception when undefined_table then
    tournaments_count := 0;
  end;

  -- Finished online games: wins, and the longest run of wins. A draw or a loss ends a run.
  begin
    with mine as (
      select coalesce(g.ended_at, g.created_at) as at,
             ((g.white_id = p_user and g.result = 'white') or (g.black_id = p_user and g.result = 'black')) as won
      from public.online_games g
      where g.status = 'finished' and g.result is not null
        and (g.white_id = p_user or g.black_id = p_user)
    ),
    marked as (
      select won,
             sum(case when won then 0 else 1 end) over (order by at) as grp
      from mine
    )
    select (select count(*) from mine where won),
           (select count(*) from mine),
           coalesce((select max(n) from (select count(*) as n from marked where won group by grp) runs), 0)
      into wins_count, online_games_count, best_win_streak;
  exception when undefined_table then
    wins_count := 0; online_games_count := 0; best_win_streak := 0;
  end;

  -- Chess rating: the best result of the rating history, and how far it rose from the start.
  begin
    select coalesce(max(round(rating_after)), 0)::int into peak_rating
      from public.rating_history where user_id = p_user;
    select coalesce(max(gain), 0)::int into rating_gain from (
      select h.category,
             max(h.rating_after) - (array_agg(h.rating_before order by h.id))[1] as gain
      from public.rating_history h where h.user_id = p_user group by h.category
    ) per_category;
  exception when undefined_table then
    peak_rating := 0; rating_gain := 0;
  end;

  begin
    select coalesce(pp.solved, 0), coalesce(pp.rating, 0), coalesce(pp.daily_days, '{}'::date[])
      into puzzles_solved, puzzle_rating, puzzle_days
      from public.puzzle_progress pp where pp.owner_id = p_user;
    if not found then
      puzzles_solved := 0; puzzle_rating := 0; puzzle_days := '{}';
    end if;
  exception when undefined_table then
    puzzles_solved := 0; puzzle_rating := 0; puzzle_days := '{}';
  end;

  -- Tournament results come from the standings of finished tournaments. A podium needs at
  -- least three registered players and a first place needs a rival, so an empty or two-player
  -- event cannot hand out a medal.
  begin
    select count(*) filter (where s."rank" <= 3 and s.played > 0 and t_players.n >= 3),
           count(*) filter (where s."rank" = 1 and s.played > 0 and t_players.n >= 2)
      into podiums, firsts
    from public.tournaments t
    join public.tournament_entries e on e.tournament_id = t.id and e.user_id = p_user and e.status = 'registered'
    cross join lateral public.tournament_standings(t.id) s
    cross join lateral (
      select count(*) as n from public.tournament_entries x where x.tournament_id = t.id and x.status = 'registered'
    ) t_players
    where t.status = 'finished' and s.user_id = p_user;
  exception when undefined_table or undefined_function then
    podiums := 0; firsts := 0;
  end;

  return jsonb_build_object(
    'games', (select count(*) from public.games where owner_id = p_user),
    'reviews', (select count(*) from public.reviews where owner_id = p_user),
    'tournaments', tournaments_count,
    'active_days', active_days,
    'lessons', lessons_count,
    'quiz_passed', quiz_count > 0,
    'progress', progress,
    'online_games', online_games_count,
    'wins', wins_count,
    'win_streak', best_win_streak,
    'rating_gain', rating_gain,
    'peak_rating', peak_rating,
    'puzzles_solved', puzzles_solved,
    'puzzle_rating', puzzle_rating,
    'puzzle_streak', public.longest_day_run(puzzle_days),
    'daily_lesson_streak', public.longest_day_run(academy_days),
    'quizzes', quiz_count,
    'tournament_podiums', podiums,
    'tournament_wins', firsts
  );
end;
$$;

revoke all on function public.achievement_facts(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- my_activity_summary: the owner's own facts, same name and result shape as before plus new keys
-- ---------------------------------------------------------------------------
create or replace function public.my_activity_summary()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    return null;
  end if;
  return public.achievement_facts(auth.uid());
end;
$$;

revoke all on function public.my_activity_summary() from public, anon;
grant execute on function public.my_activity_summary() to authenticated;

-- ---------------------------------------------------------------------------
-- refresh_my_achievements: grants what the stored events already prove
-- ---------------------------------------------------------------------------
create or replace function public.refresh_my_achievements()
returns text[]
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  f jsonb;
  granted text[] := '{}';
  candidate text;
  n integer;
begin
  if uid is null then
    return '{}';
  end if;
  f := public.achievement_facts(uid);

  for candidate in
    select code from (
      values
        ('first_game',          (f ->> 'games')::int >= 1),
        ('first_review',        (f ->> 'reviews')::int >= 1),
        ('reviews_5',           (f ->> 'reviews')::int >= 5),
        ('reviews_20',          (f ->> 'reviews')::int >= 20),
        ('lessons_3',           (f ->> 'lessons')::int >= 3),
        ('lessons_6',           (f ->> 'lessons')::int >= 6),
        ('level_quiz',          (f ->> 'quizzes')::int >= 1),
        ('first_tournament',    (f ->> 'tournaments')::int >= 1),
        ('active_week',         (f ->> 'active_days')::int >= 3),
        ('first_win',           (f ->> 'wins')::int >= 1),
        ('wins_10',             (f ->> 'wins')::int >= 10),
        ('win_streak_3',        (f ->> 'win_streak')::int >= 3),
        ('win_streak_5',        (f ->> 'win_streak')::int >= 5),
        ('rating_up_100',       (f ->> 'rating_gain')::int >= 100),
        ('rating_1400',         (f ->> 'peak_rating')::int >= 1400),
        ('rating_1600',         (f ->> 'peak_rating')::int >= 1600),
        ('puzzles_10',          (f ->> 'puzzles_solved')::int >= 10),
        ('puzzles_50',          (f ->> 'puzzles_solved')::int >= 50),
        ('puzzles_200',         (f ->> 'puzzles_solved')::int >= 200),
        ('puzzle_streak_3',     (f ->> 'puzzle_streak')::int >= 3),
        ('puzzle_streak_7',     (f ->> 'puzzle_streak')::int >= 7),
        ('puzzle_streak_30',    (f ->> 'puzzle_streak')::int >= 30),
        ('puzzle_rating_1150',  (f ->> 'puzzle_rating')::int >= 1150),
        ('puzzle_rating_1600',  (f ->> 'puzzle_rating')::int >= 1600),
        ('daily_lesson_3',      (f ->> 'daily_lesson_streak')::int >= 3),
        ('daily_lesson_7',      (f ->> 'daily_lesson_streak')::int >= 7),
        ('quizzes_3',           (f ->> 'quizzes')::int >= 3),
        ('quizzes_5',           (f ->> 'quizzes')::int >= 5),
        ('tournament_podium',   (f ->> 'tournament_podiums')::int >= 1),
        ('tournament_winner',   (f ->> 'tournament_wins')::int >= 1)
    ) as rules (code, earned)
    where earned
  loop
    insert into public.user_achievements (user_id, code)
    values (uid, candidate)
    on conflict (user_id, code) do nothing;
    get diagnostics n = row_count;
    if n > 0 then
      granted := granted || candidate;
    end if;
  end loop;

  return granted;
end;
$$;

revoke all on function public.refresh_my_achievements() from public, anon;
grant execute on function public.refresh_my_achievements() to authenticated;

-- Checks after applying (run as a signed-in test user, not against real people):
--   select public.refresh_my_achievements();  -- first call may grant, second returns {}
--   select public.my_activity_summary();      -- old keys plus the new ones
--   insert into public.user_achievements (user_id, code) values (auth.uid(), 'wins_10');  -- must fail (no policy)
--   select public.achievement_facts(auth.uid());  -- must fail: not granted to clients
