-- 2026-12-06: close the block-relation oracles.
-- Additive. Applied to production.
--
-- Why: is_blocked(a,b), dm_can_talk(p_me,p_other) and is_muted(p_user) are SECURITY DEFINER
-- helpers that take the ids they answer about as arguments. Any signed-in account (and, for
-- is_muted, any anonymous visitor) could ask about two unrelated people and learn whether they
-- have blocked each other, whether they are allowed to message each other, and whether one of
-- them is muted. Same class of leak as is_blocked_pair / are_friends / can_see_post, closed in
-- 2026-12-06-privacy-revoke-helper-rpcs.sql.
--
-- What changes:
--   1. public.is_blocked_with_me(p_other) - a new helper for the one RLS policy that needs a
--      block check. It takes only the other person's id and reads the caller from auth.uid().
--   2. policy follows_insert_own uses it instead of is_blocked(auth.uid(), ...).
--   3. is_blocked, dm_can_talk and is_muted lose EXECUTE for public, anon and authenticated.
--      Every remaining caller is SECURITY DEFINER and therefore unaffected, because it runs as
--      the function owner: community_feed, create_post, create_comment, following_feed,
--      follow_player, friends_presence, chat_messages_list, send_chat_message, can_see_post,
--      dm_open_thread, dm_send, friend_requests_validate, game_challenges_validate.
--      The client never calls these three directly (checked: no reference in src/).
--
-- Left alone on purpose: can_see_tournament(p_tournament) - it takes no viewer id, it reads
-- auth.uid() itself, so an anonymous call only reports whether a tournament is public.
-- community_media_ok(p_owner,p_path,p_sticker) - a validation helper, not a disclosure.
--
-- REVERSAL (run exactly this to undo):
--   alter policy follows_insert_own on public.follows
--     with check ((follower_id = auth.uid())
--                 and (not public.is_blocked(auth.uid(), followee_id))
--                 and (not public.is_blocked(followee_id, auth.uid())));
--   grant execute on function public.is_blocked(uuid, uuid) to authenticated;
--   grant execute on function public.dm_can_talk(uuid, uuid) to authenticated;
--   grant execute on function public.is_muted(uuid) to anon, authenticated;
--   drop function if exists public.is_blocked_with_me(uuid);
-- The three helpers keep their bodies; only their grants were removed.

create or replace function public.is_blocked_with_me(p_other uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select p_other is not null
     and auth.uid() is not null
     and exists (
       select 1 from public.user_blocks bl
       where (bl.blocker_id = auth.uid() and bl.blocked_id = p_other)
          or (bl.blocker_id = p_other and bl.blocked_id = auth.uid())
     );
$$;

revoke all on function public.is_blocked_with_me(uuid) from public;
grant execute on function public.is_blocked_with_me(uuid) to authenticated;

alter policy follows_insert_own on public.follows
  with check (
    (follower_id = auth.uid())
    and not public.is_blocked_with_me(followee_id)
  );

revoke execute on function public.is_blocked(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.dm_can_talk(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.is_muted(uuid) from public, anon, authenticated;
