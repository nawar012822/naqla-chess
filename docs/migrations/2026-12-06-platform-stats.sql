-- The numbers the home page shows have to be counted, not written.
--
-- One read-only function, callable by a signed-out visitor, that returns the real counts this
-- database holds. The home page shows the content numbers and the account count today; the rest
-- are returned here so showing them later is a change in the page, not in the database.
--
-- Two rules this function keeps:
--   * a game with no moves was never played, so it is not counted as one (the finished online
--     row that never received a move is a test artifact, not a played game);
--   * an account that its owner deleted, or that is not active, is not counted as a player;
--   * lessons and levels are counted from academy_lesson_levels, the table the academy progress is
--     stored against, so the page does not have to import the lesson content to count it.
--
-- Additive and safe to re-run: creates one function, touches no table.

create or replace function public.platform_stats()
returns jsonb
language sql
security definer
set search_path to 'public'
stable
as $function$
  select jsonb_build_object(
    'puzzles_active', (select count(*) from public.puzzles p where coalesce(p.active, false)),
    'puzzle_themes', (select count(distinct p.theme) from public.puzzles p where coalesce(p.active, false)),
    'lessons', (select count(distinct a.lesson_id) from public.academy_lesson_levels a),
    'levels', (select count(distinct a.level_ord) from public.academy_lesson_levels a),
    'accounts', (select count(*) from public.profiles pr where coalesce(pr.status, 'active') = 'active'),
    'games_saved', (select count(*) from public.games),
    'games_played_online', (
      select count(distinct g.id) from public.online_games g
       where exists (select 1 from public.online_moves m where m.game_id = g.id)
    ),
    'puzzle_attempts', (select count(*) from public.puzzle_attempts),
    'reviews', (select count(*) from public.reviews),
    'tournaments', (select count(*) from public.tournaments),
    'posts', (select count(*) from public.posts),
    'as_of', to_jsonb(now())
  );
$function$;

revoke all on function public.platform_stats() from public;
grant execute on function public.platform_stats() to anon, authenticated;
