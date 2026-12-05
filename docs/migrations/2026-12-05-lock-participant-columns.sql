-- NAQLA Chess: a request or challenge must keep the two people it was created between.
--
-- Found in the security pass: the UPDATE policies on friend_requests and game_challenges only
-- check that the caller is a participant and that the new status is allowed. They do not stop the
-- caller from rewriting from_id / to_id (or challenger_id / opponent_id) in the same update. The
-- recipient of a request could set from_id to ANY other player and accept it: the settle trigger
-- then created a friendship between the recipient and that player, with no request and no consent
-- from that player. That bypasses friends-only messages and challenges. Proven on throwaway
-- accounts.
--
-- Fix: triggers that refuse changes to the participant columns (and id, created_at) when the
-- statement comes straight from the browser roles. Server functions (SECURITY DEFINER) keep
-- working. Additive: two functions, two triggers, no data changed.
-- To undo: drop trigger friend_requests_lock_participants on public.friend_requests;
--          drop trigger game_challenges_lock_participants on public.game_challenges;

create or replace function public.friend_requests_lock_participants()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user in ('anon', 'authenticated') then
    if new.id is distinct from old.id
       or new.from_id is distinct from old.from_id
       or new.to_id is distinct from old.to_id
       or new.created_at is distinct from old.created_at then
      raise exception 'protected-column' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists friend_requests_lock_participants on public.friend_requests;
create trigger friend_requests_lock_participants
  before update on public.friend_requests
  for each row execute function public.friend_requests_lock_participants();

create or replace function public.game_challenges_lock_participants()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user in ('anon', 'authenticated') then
    if new.id is distinct from old.id
       or new.challenger_id is distinct from old.challenger_id
       or new.opponent_id is distinct from old.opponent_id
       or new.created_at is distinct from old.created_at then
      raise exception 'protected-column' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists game_challenges_lock_participants on public.game_challenges;
create trigger game_challenges_lock_participants
  before update on public.game_challenges
  for each row execute function public.game_challenges_lock_participants();
