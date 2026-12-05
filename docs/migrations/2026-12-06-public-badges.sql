-- ---------------------------------------------------------------------------
-- Badges on a profile reached by handle (5.14)
--
-- A visitor page opened from a shared link knows only the handle. public.profiles is readable by
-- its owner, and public.user_roles by the person and the owner, so a visitor has no way to learn
-- that the profile belongs to staff. This adds one narrow read keyed by handle that returns the
-- staff badge and nothing else. It does not widen public.profiles, does not expose a user id, and
-- returns null for a profile the owner has not made public, exactly like public_profile(handle).
--
-- Additive only.
-- ---------------------------------------------------------------------------

create or replace function public.public_profile_badges(handle_input text)
returns jsonb
language sql
security definer
stable
set search_path = public
as $$
  select jsonb_build_object(
    'handle', p.handle,
    'roles', coalesce((
      select jsonb_agg(b.role order by b.role)
      from (
        select distinct r.role
        from public.user_roles r
        where r.user_id = p.id and r.role in ('owner', 'admin', 'moderator')
      ) b
    ), '[]'::jsonb)
  )
  from public.profiles p
  where p.handle is not null
    and lower(p.handle) = lower(trim(coalesce(handle_input, '')))
    and coalesce((p.privacy ->> 'public')::boolean, false) is true;
$$;

revoke all on function public.public_profile_badges(text) from public;
grant execute on function public.public_profile_badges(text) to anon, authenticated;

-- select public.public_profile_badges('somehandle');
