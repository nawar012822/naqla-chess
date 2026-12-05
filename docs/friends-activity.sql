-- Friends activity feed (spec 5.11, متابعة نشاط الأصدقاء).
-- One page of what your friends did: finished games, finished tournaments with their real place
-- from tournament_standings, and new achievements. Newest first, capped at 50, paged with p_before.
-- Friendships only, blocks remove the pair, and a profile whose visibility is 'private' or whose
-- show_games is off never appears.

create or replace function public.friends_activity(p_limit integer default 20, p_before timestamptz default null)
returns table(kind text, actor_id uuid, actor_name text, at timestamptz, game_id uuid, result text,
              opponent_name text, time_category text, rated boolean, tournament_id uuid,
              tournament_name text, place integer, achievement text)
language sql stable security definer set search_path = public as $$
  with me as (select auth.uid() as uid),
  friends as (
    select case when f.user_a = (select uid from me) then f.user_b else f.user_a end as friend_id
    from public.friendships f
    where (select uid from me) is not null
      and ((select uid from me) in (f.user_a, f.user_b))
      and not exists (
        select 1 from public.user_blocks b
        where (b.blocker_id = (select uid from me) and b.blocked_id = case when f.user_a = (select uid from me) then f.user_b else f.user_a end)
           or (b.blocker_id = case when f.user_a = (select uid from me) then f.user_b else f.user_a end and b.blocked_id = (select uid from me))
      )
  ),
  visible as (
    select f.friend_id from friends f
    left join public.profile_privacy pp on pp.user_id = f.friend_id
    where coalesce(pp.visibility, 'public') <> 'private'
  ),
  games as (
    select 'game'::text as kind, v.friend_id as actor_id,
           coalesce(nullif(btrim(pr.display_name), ''), 'لاعب') as actor_name,
           coalesce(g.ended_at, g.last_move_at, g.created_at) as at,
           g.id as game_id,
           g.result,
           coalesce(nullif(btrim(op.display_name), ''), 'لاعب') as opponent_name,
           g.time_category, g.rated, null::uuid as tournament_id, null::text as tournament_name,
           null::int as place, null::text as achievement
    from visible v
    join public.online_games g on g.status = 'finished' and v.friend_id in (g.white_id, g.black_id)
    left join public.profile_privacy pp on pp.user_id = v.friend_id
    left join public.profiles pr on pr.id = v.friend_id
    left join public.profiles op on op.id = case when g.white_id = v.friend_id then g.black_id else g.white_id end
    where g.result is not null and coalesce(pp.show_games, true)
  ),
  tournaments as (
    select 'tournament'::text, v.friend_id,
           coalesce(nullif(btrim(pr.display_name), ''), 'لاعب'),
           coalesce(t.updated_at, t.starts_at),
           null::uuid, null::text, null::text, null::text, null::boolean,
           t.id, t.name,
           (select s."rank" from public.tournament_standings(t.id) s where s.user_id = v.friend_id),
           null::text
    from visible v
    join public.tournament_entries e on e.user_id = v.friend_id and e.status = 'registered'
    join public.tournaments t on t.id = e.tournament_id and t.status = 'finished'
    left join public.profiles pr on pr.id = v.friend_id
  ),
  achievements as (
    select 'achievement'::text, v.friend_id,
           coalesce(nullif(btrim(pr.display_name), ''), 'لاعب'),
           ua.earned_at,
           null::uuid, null::text, null::text, null::text, null::boolean,
           null::uuid, null::text, null::int, ua.code
    from visible v
    join public.user_achievements ua on ua.user_id = v.friend_id
    left join public.profiles pr on pr.id = v.friend_id
  ),
  all_rows as (
    select * from games union all select * from tournaments union all select * from achievements
  )
  select * from all_rows
  where (select uid from me) is not null
    and (p_before is null or all_rows.at < p_before)
  order by all_rows.at desc
  limit greatest(1, least(coalesce(p_limit, 20), 50));
$$;
