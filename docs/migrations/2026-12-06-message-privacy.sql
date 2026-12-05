-- ---------------------------------------------------------------------------
-- Who can message me, and who can challenge me (5.11 / 5.12)
--
-- profile_privacy already carried allow_challenges and the challenge trigger enforced it.
-- Messaging had no setting at all: dm_can_talk required friendship, so "everyone" was impossible.
-- This adds allow_messages next to it and makes dm_can_talk read the recipient's setting.
-- Friends only stays the default, and a block in either direction still beats any setting.
--
-- Additive only: one column with a default, and one function replaced by a wider version.
-- ---------------------------------------------------------------------------

alter table public.profile_privacy
  add column if not exists allow_messages text not null default 'friends';

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'profile_privacy_allow_messages_check'
      and conrelid = 'public.profile_privacy'::regclass
  ) then
    alter table public.profile_privacy
      add constraint profile_privacy_allow_messages_check
      check (allow_messages in ('anyone', 'friends', 'nobody'));
  end if;
end $$;

-- True when p_me may send p_other a message. Directional now: the recipient decides.
-- Order matters: a block wins over every setting, and the setting is read from the recipient only.
create or replace function public.dm_can_talk(p_me uuid, p_other uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select p_me is not null and p_other is not null and p_me <> p_other
    and not public.is_blocked(p_me, p_other)
    and not public.is_blocked(p_other, p_me)
    and case coalesce(
          (select pp.allow_messages from public.profile_privacy pp where pp.user_id = p_other),
          'friends')
          when 'nobody' then false
          when 'friends' then public.are_friends(p_me, p_other)
          else true
        end;
$$;
revoke all on function public.dm_can_talk(uuid, uuid) from public;
grant execute on function public.dm_can_talk(uuid, uuid) to authenticated;

-- Challenges need no change: game_challenges_validate already reads allow_challenges and checks the
-- block before it, so both rules answer to the same table.
