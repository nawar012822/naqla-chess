-- ---------------------------------------------------------------------------
-- NAQLA accounts, round 2 (5.14): ratings and tournament record on the public profile
--
-- Additive only: it replaces one function with a wider version and adds no columns, so the
-- frontend that is live right now keeps reading the fields it already knows. Two new privacy
-- keys are read from the same profiles.privacy jsonb; anything missing keeps the defaults
-- below, which is what existing rows have.
-- ---------------------------------------------------------------------------

create or replace function public.public_profile(handle_input text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  p public.profiles%rowtype;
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
  select * into p from public.profiles
    where handle is not null and lower(handle) = lower(trim(coalesce(handle_input, '')));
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
$$;

revoke all on function public.public_profile(text) from public;
grant execute on function public.public_profile(text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Pictures for lists: leaderboard, community and chat ask for many ids at once.
-- The rule is the profile's own rule: a picture is returned when the profile is public or the
-- caller is that person. Anyone else gets nothing back and their page shows the letter instead.
-- ---------------------------------------------------------------------------
create or replace function public.public_avatars(ids uuid[])
returns table (user_id uuid, avatar_url text)
language sql
security definer
set search_path = public
stable
as $$
  select p.id, p.avatar_url
  from public.profiles p
  where p.id = any(ids)
    and p.avatar_url is not null
    and (
      p.id = auth.uid()
      or coalesce((coalesce(p.privacy, '{}'::jsonb) ->> 'public')::boolean, false)
    );
$$;

revoke all on function public.public_avatars(uuid[]) from public;
-- The leaderboard is readable without an account, so the picture lookup is too; the function
-- itself still refuses everyone who is neither the owner nor a public profile.
grant execute on function public.public_avatars(uuid[]) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Moderator removal of a profile picture
--
-- A moderator (owner, admin or moderator role) can take a picture down: the profile stops showing
-- it, the file leaves the bucket, the action is written to the audit log, and the person is told
-- through their notifications. Nobody else can call it.
-- ---------------------------------------------------------------------------
create or replace function public.admin_remove_avatar(p_user uuid, p_reason text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  actor uuid := auth.uid();
  target_email text;
  files text[];
begin
  if not public.has_role(array['owner', 'admin', 'moderator']) then
    raise exception 'not-moderator' using errcode = '42501';
  end if;
  if p_user is null then
    raise exception 'missing-user' using errcode = '22004';
  end if;

  select email into target_email from auth.users where id = p_user;
  if target_email is null then
    return jsonb_build_object('ok', false, 'error', 'missing-user');
  end if;

  -- The files are handed back to the caller: Supabase blocks direct deletes on storage tables, so
  -- the admin page removes them through the storage API, which the policy below allows.
  select coalesce(array_agg(name), '{}') into files
    from storage.objects
    where bucket_id = 'avatars' and (storage.foldername(name))[1] = p_user::text;

  update public.profiles set avatar_url = null where id = p_user;

  insert into public.audit_log (actor_id, action, target_user, target_email, detail)
  values (actor, 'avatar_removed', p_user, target_email, jsonb_build_object('reason', coalesce(p_reason, '')));

  -- The notice must never be the reason the removal fails, so it is best effort.
  begin
    insert into public.notifications (user_id, kind, category, params, link, dedupe_key)
    values (
      p_user,
      'moderation_hide',
      'moderation',
      jsonb_build_object('reason', coalesce(p_reason, '')),
      '/profile',
      'avatar_removed:' || extract(epoch from now())::bigint::text
    );
  exception when others then null;
  end;

  return jsonb_build_object('ok', true, 'files', files);
end;
$$;

revoke all on function public.admin_remove_avatar(uuid, text) from public;
grant execute on function public.admin_remove_avatar(uuid, text) to authenticated;

-- Moderators may delete pictures in the avatars bucket, which is what admin_remove_avatar hands back.
drop policy if exists "avatars are deleted by a moderator" on storage.objects;
create policy "avatars are deleted by a moderator"
  on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and public.has_role(array['owner', 'admin', 'moderator']));
