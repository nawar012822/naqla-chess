-- Social graph, second pass: one privacy model, not two.
--
-- The accounts batch already owns profile privacy (profiles.privacy) and the public profile page
-- (/player?u=<handle>). This file stops the social track from keeping a second set of visibility
-- switches: profile_privacy keeps only the setting that is social, who may challenge you, and the
-- read-only views below drop the duplicate visibility columns.
--
-- Safe to run twice. The four views are the social track own and are recreated; no table, row or
-- column is dropped.

-- The public player surface the friends flow reads: identity, whether the owner published their
-- profile, their handle (for the public page) and their challenge policy.
drop view if exists public.public_profiles;
create view public.public_profiles as
select
  p.id,
  p.display_name,
  p.handle,
  p.bio,
  p.avatar_url,
  p.created_at,
  coalesce((p.privacy ->> 'public')::boolean, false) as is_public,
  coalesce((select pp.allow_challenges from public.profile_privacy pp where pp.user_id = p.id), 'friends') as allow_challenges,
  (select count(*) from public.friendships f where f.user_a = p.id or f.user_b = p.id) as friend_count
from public.profiles p
where coalesce(p.status, 'active') = 'active';

grant select on public.public_profiles to anon, authenticated;

-- Standings: every rated player, like every other chess site. What the owner publishes controls the
-- profile page, not whether their rating counts.
drop view if exists public.leaderboard;
create view public.leaderboard as
select
  r.user_id,
  p.display_name,
  r.category,
  r.rating,
  r.games,
  r.updated_at
from public.user_ratings r
join public.profiles p on p.id = r.user_id
where coalesce(p.status, 'active') = 'active';

grant select on public.leaderboard to anon, authenticated;

drop view if exists public.rating_progress_weekly;
create view public.rating_progress_weekly as
select
  h.user_id,
  p.display_name,
  h.category,
  sum(h.rating_after - h.rating_before) as delta,
  count(*) as games,
  max(h.created_at) as last_game_at
from public.rating_history h
join public.profiles p on p.id = h.user_id
where h.created_at > now() - interval '7 days'
  and coalesce(p.status, 'active') = 'active'
group by h.user_id, p.display_name, h.category;

drop view if exists public.rating_progress_monthly;
create view public.rating_progress_monthly as
select
  h.user_id,
  p.display_name,
  h.category,
  sum(h.rating_after - h.rating_before) as delta,
  count(*) as games,
  max(h.created_at) as last_game_at
from public.rating_history h
join public.profiles p on p.id = h.user_id
where h.created_at > now() - interval '30 days'
  and coalesce(p.status, 'active') = 'active'
group by h.user_id, p.display_name, h.category;

grant select on public.rating_progress_weekly to anon, authenticated;
grant select on public.rating_progress_monthly to anon, authenticated;
