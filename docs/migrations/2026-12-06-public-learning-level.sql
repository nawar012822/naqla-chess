-- ---------------------------------------------------------------------------
-- Learning level on a profile reached by handle (5.14)
--
-- public.profile_learning_level is keyed by user id, and public_profile(handle) deliberately
-- returns no id, so the shared-link page cannot show the level. This adds one read keyed by
-- handle that returns the level and nothing else. It honours the same two switches public_profile
-- does: the profile has to be public, and the owner has to be showing their learning progress.
--
-- learning_level is the count of levels COMPLETED in an unbroken run from level 1, the same
-- number the view reports; the page shows that plus one as the level the player is on.
--
-- Additive only: one new function, nothing dropped, public.profiles untouched.
-- ---------------------------------------------------------------------------

create or replace function public.public_profile_learning_level(handle_input text)
returns jsonb
language sql
security definer
stable
set search_path = public
as $$
  select jsonb_build_object(
    'handle', p.handle,
    'learning_level', coalesce(l.learning_level, 0),
    'lessons_done', coalesce(l.lessons_done, 0)
  )
  from public.profiles p
  left join public.profile_learning_level l on l.user_id = p.id
  where p.handle is not null
    and lower(p.handle) = lower(trim(coalesce(handle_input, '')))
    and coalesce((p.privacy ->> 'public')::boolean, false) is true
    and coalesce((p.privacy ->> 'showLearning')::boolean, true) is true;
$$;

revoke all on function public.public_profile_learning_level(text) from public;
grant execute on function public.public_profile_learning_level(text) to anon, authenticated;
