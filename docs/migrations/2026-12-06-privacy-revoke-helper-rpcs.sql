-- Privacy fix: three SECURITY DEFINER helpers were callable by anyone (anon and signed in) with ids
-- chosen by the caller, so anyone could ask "has A blocked B", "are A and B friends" and "can X see
-- post Y". Proven live on 2026-12-06 (a third account and an anonymous call both got `true` for an
-- unrelated pair). The helpers are only used inside other SECURITY DEFINER functions (community_feed,
-- post_comments_list, like_post, create_comment, chat_messages_list, dm_can_talk, friends_presence and
-- the validate triggers), which run as the owner, so they keep working. No RLS policy uses them.
--
-- TO UNDO (exact statements):
--   grant execute on function public.is_blocked_pair(uuid, uuid) to anon, authenticated;
--   grant execute on function public.are_friends(uuid, uuid) to anon, authenticated;
--   grant execute on function public.can_see_post(uuid, uuid) to anon, authenticated;

revoke execute on function public.is_blocked_pair(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.are_friends(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.can_see_post(uuid, uuid) from public, anon, authenticated;
