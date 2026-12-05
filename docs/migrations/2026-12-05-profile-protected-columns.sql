-- NAQLA Chess: players must not be able to change their own moderation state.
--
-- Found in the security pass: the profiles UPDATE policy lets a player edit their own row, and the
-- browser role had UPDATE on every column, so a suspended or muted player could lift their own
-- suspension or mute straight through the API (status, suspended_reason, suspended_until,
-- chat_muted_until). Proven on a throwaway account.
--
-- Fix: a trigger that refuses changes to those columns (and id, created_at) when the statement
-- comes straight from the browser roles. The staff functions (mod_set_user_status, mod_mute_user,
-- mod_unmute_user and the others) are SECURITY DEFINER, so inside them the current role is the
-- function owner and they keep working. Additive: one function, one trigger, no data changed.
-- To undo: drop trigger profiles_protect_columns on public.profiles;

create or replace function public.profiles_protect_columns()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user in ('anon', 'authenticated') then
    if new.status is distinct from old.status
       or new.suspended_reason is distinct from old.suspended_reason
       or new.suspended_until is distinct from old.suspended_until
       or new.chat_muted_until is distinct from old.chat_muted_until
       or new.id is distinct from old.id
       or new.created_at is distinct from old.created_at then
      raise exception 'protected-column' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_protect_columns on public.profiles;
create trigger profiles_protect_columns
  before update on public.profiles
  for each row execute function public.profiles_protect_columns();
