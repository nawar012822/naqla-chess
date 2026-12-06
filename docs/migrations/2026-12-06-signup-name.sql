-- ---------------------------------------------------------------------------
-- The public name never comes from the email address (5.2)
--
-- handle_new_user used the part of the address before @ as the display name, so signing up as
-- someone+work@example.com published "someone+work" on the profile, the community and the
-- leaderboard. The signup form now asks for a name and passes it in user metadata; when a name
-- is missing (API signups) the profile keeps no public name at all and the app shows a neutral
-- label, never a piece of the address.
--
-- Additive: replaces one trigger function, stores nothing new.
-- ---------------------------------------------------------------------------

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  wanted text;
begin
  wanted := nullif(btrim(coalesce(new.raw_user_meta_data ->> 'display_name', '')), '');
  if wanted is not null and char_length(wanted) > 40 then
    wanted := left(wanted, 40);
  end if;
  insert into public.profiles (id, display_name)
  values (new.id, wanted)
  on conflict (id) do nothing;
  return new;
end;
$$;
