-- Earning an achievement should be visible, not silent.
--
-- The grant already happened in the database from stored events; the only thing missing was that
-- nobody told the player. Each newly granted code now writes one notification through
-- notify_internal, which respects the player's learning switch and the global mute, and which
-- dedupes on (user_id, dedupe_key) so a second refresh never repeats the same message.
--
-- Safe to run more than once: it only replaces a function, and the notification insert is guarded
-- by the same on-conflict rule that granted the achievement in the first place.

create or replace function public.refresh_my_achievements()
returns text[]
language plpgsql
security definer
set search_path to 'public'
as $function$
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
      -- Tell the player. A muted or switched-off player simply gets nothing here.
      perform public.notify_internal(
        uid,
        'achievement',
        jsonb_build_object('code', candidate),
        '/profile',
        'achievement:' || candidate
      );
    end if;
  end loop;

  return granted;
end;
$function$;
