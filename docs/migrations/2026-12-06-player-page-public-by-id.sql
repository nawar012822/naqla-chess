-- 5.14 player page: a profile is public because its privacy switches say so, not because it has a handle.
--
-- The page used to decide "public" by resolving a handle first, so a public account without a handle
-- opened as "الملف خاص" to visitors while still being listed on the leaderboard. The payload now lives
-- in one builder, and there are two ways in: by handle (the shared link) and by id (/players/<id>).
-- Both read profiles.privacy, the field the privacy switches actually write.

create or replace function private.public_profile_payload(p public.profiles)
returns jsonb
language plpgsql
stable
set search_path to 'public', 'private'
as $function$
declare
  privacy jsonb;
  show_bio boolean;
  show_joined boolean;
  show_learning boolean;
  show_achievements boolean;
  show_games boolean;
  show_stats boolean;
  show_ratings boolean;
  show_tournaments boolean;
  result jsonb;
begin
  if p.id is null then
    return null;
  end if;

  privacy := coalesce(p.privacy, '{}'::jsonb);
  if coalesce((privacy ->> 'public')::boolean, false) is not true then
    return null;
  end if;

  show_bio := coalesce((privacy ->> 'showBio')::boolean, true);
  show_joined := coalesce((privacy ->> 'showJoined')::boolean, true);
  show_learning := coalesce((privacy ->> 'showLearning')::boolean, true);
  show_achievements := coalesce((privacy ->> 'showAchievements')::boolean, true);
  show_games := coalesce((privacy ->> 'showGames')::boolean, false);
  show_stats := coalesce((privacy ->> 'showStats')::boolean, true);
  show_ratings := coalesce((privacy ->> 'showRatings')::boolean, true);
  show_tournaments := coalesce((privacy ->> 'showTournaments')::boolean, true);

  select jsonb_build_object(
    'handle', p.handle,
    'display_name', p.display_name,
    'avatar_url', p.avatar_url,
    'bio', case when show_bio then p.bio else null end,
    'joined_at', case when show_joined then p.created_at else null end,
    'learning', case when show_learning then jsonb_build_object(
      'lessons', (select count(*) from jsonb_array_elements_text(
        case when jsonb_typeof(coalesce(p.academy_progress, '[]'::jsonb)) = 'array' then coalesce(p.academy_progress, '[]'::jsonb) else '[]'::jsonb end
      ) as value where value not like 'quiz:%'),
      'quiz_passed', exists (select 1 from jsonb_array_elements_text(
        case when jsonb_typeof(coalesce(p.academy_progress, '[]'::jsonb)) = 'array' then coalesce(p.academy_progress, '[]'::jsonb) else '[]'::jsonb end
      ) as value where value like 'quiz:%')
    ) else null end,
    'stats', case when show_stats then jsonb_build_object(
      'games', (select count(*) from public.games g where g.owner_id = p.id and not coalesce(g.hidden, false)),
      'reviews', (select count(*) from public.reviews r where r.owner_id = p.id and not coalesce(r.hidden, false))
    ) else null end,
    'ratings', case when show_ratings then coalesce((
      select jsonb_agg(jsonb_build_object(
        'category', r.category,
        'rating', round(r.rating)::int,
        'games', r.games
      ) order by r.category)
      from public.user_ratings r
      where r.user_id = p.id and coalesce(r.games, 0) > 0
    ), '[]'::jsonb) else '[]'::jsonb end,
    'tournaments', case when show_tournaments then coalesce((
      select jsonb_agg(jsonb_build_object(
        'name', t.name,
        'format', t.format,
        'time_control', t.time_control,
        'starts_at', t.starts_at,
        'status', t.status,
        'entry_status', te.status
      ) order by coalesce(t.starts_at, t.created_at) desc)
      from public.tournament_entries te
      join public.tournaments t on t.id = te.tournament_id
      where te.user_id = p.id and coalesce(t.status, '') <> 'canceled'
    ), '[]'::jsonb) else '[]'::jsonb end,
    'achievements', case when show_achievements then coalesce((
      select jsonb_agg(jsonb_build_object('code', ua.code, 'earned_at', ua.earned_at) order by ua.earned_at)
      from public.user_achievements ua where ua.user_id = p.id
    ), '[]'::jsonb) else '[]'::jsonb end,
    'games', case when show_games then coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', g.id,
        'pgn', g.pgn,
        'white_name', g.white_name,
        'black_name', g.black_name,
        'result', g.result,
        'time_class', g.time_class,
        'played_at', coalesce(g.played_at, g.created_at)
      ) order by coalesce(g.played_at, g.created_at) desc)
      from (
        select * from public.games
        where owner_id = p.id and not coalesce(hidden, false)
        order by coalesce(played_at, created_at) desc
        limit 10
      ) g
    ), '[]'::jsonb) else '[]'::jsonb end
  ) into result;

  return result;
end;
$function$;

revoke all on function private.public_profile_payload(public.profiles) from public;

create or replace function public.public_profile(handle_input text)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'private'
as $function$
declare
  p public.profiles%rowtype;
begin
  select * into p from public.profiles
    where handle is not null and lower(handle) = lower(trim(coalesce(handle_input, '')));
  if p.id is null then
    return null;
  end if;
  return private.public_profile_payload(p);
end;
$function$;

-- The same payload by id, for /players/<id>: an account with no handle is still public when its
-- privacy switches say public. Returns null for a private profile or a suspended one, exactly as
-- the handle path does.
create or replace function public.public_profile_of(p_user uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'private'
as $function$
declare
  p public.profiles%rowtype;
begin
  if p_user is null then
    return null;
  end if;
  select * into p from public.profiles where id = p_user;
  if p.id is null then
    return null;
  end if;
  if coalesce(p.status, 'active') <> 'active' then
    return null;
  end if;
  return private.public_profile_payload(p);
end;
$function$;

revoke all on function public.public_profile_of(uuid) from public;
grant execute on function public.public_profile_of(uuid) to anon, authenticated;
grant execute on function public.public_profile(text) to anon, authenticated;
