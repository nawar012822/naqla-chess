-- Community notifications: a comment or a reaction on your post tells you once.
-- Applied to the live project on 2025-12-06. Additive: two new kinds, two triggers, one widened
-- kind check. Both kinds land in the social category, so the existing switches and mute apply,
-- and notify_internal still enforces the 90-day trim and the dedupe key.

alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind = any (array[
  'friend_request','friend_accepted','challenge','message','comment','reaction',
  'tournament_started','tournament_reminder','tournament_result',
  'learning_reminder','lesson_unlocked','achievement',
  'moderation_action','appeal_result','welcome','announcement',
  'moderation_mute','moderation_warning','moderation_ban','moderation_hide']::text[]));

create or replace function public.notification_category(k text)
returns text language sql immutable as $function$
  select case k
    when 'friend_request' then 'social' when 'friend_accepted' then 'social' when 'challenge' then 'social' when 'message' then 'social'
    when 'comment' then 'social' when 'reaction' then 'social'
    when 'tournament_started' then 'tournament' when 'tournament_reminder' then 'tournament' when 'tournament_result' then 'tournament'
    when 'learning_reminder' then 'learning' when 'lesson_unlocked' then 'learning' when 'achievement' then 'learning'
    when 'moderation_action' then 'moderation' when 'appeal_result' then 'moderation'
    when 'moderation_mute' then 'moderation' when 'moderation_warning' then 'moderation'
    when 'moderation_ban' then 'moderation' when 'moderation_hide' then 'moderation'
    when 'welcome' then 'system' when 'announcement' then 'system'
    else null end
$function$;

create or replace function public.post_comments_notify()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_author uuid; v_name text;
begin
  if coalesce(new.hidden, false) then return new; end if;
  select p.author_id into v_author from public.posts p where p.id = new.post_id and not coalesce(p.hidden, false);
  if v_author is null or v_author = new.author_id then return new; end if;
  if exists (select 1 from public.user_blocks b
             where (b.blocker_id = v_author and b.blocked_id = new.author_id)
                or (b.blocker_id = new.author_id and b.blocked_id = v_author)) then
    return new;
  end if;
  select coalesce(nullif(pr.display_name, ''), 'لاعب') into v_name from public.profiles pr where pr.id = new.author_id;
  perform public.notify_internal(
    v_author, 'comment',
    jsonb_build_object('name', coalesce(v_name, 'لاعب'), 'message', left(coalesce(new.body, ''), 120)),
    '/community', 'comment:' || new.id::text, new.author_id);
  return new;
end $$;

drop trigger if exists post_comments_notify_after on public.post_comments;
create trigger post_comments_notify_after after insert on public.post_comments
for each row execute function public.post_comments_notify();

create or replace function public.post_reactions_notify()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_author uuid; v_name text; v_body text;
begin
  select p.author_id, left(coalesce(p.body, ''), 120) into v_author, v_body
  from public.posts p where p.id = new.post_id and not coalesce(p.hidden, false);
  if v_author is null or v_author = new.user_id then return new; end if;
  if exists (select 1 from public.user_blocks b
             where (b.blocker_id = v_author and b.blocked_id = new.user_id)
                or (b.blocker_id = new.user_id and b.blocked_id = v_author)) then
    return new;
  end if;
  select coalesce(nullif(pr.display_name, ''), 'لاعب') into v_name from public.profiles pr where pr.id = new.user_id;
  perform public.notify_internal(
    v_author, 'reaction',
    jsonb_build_object('name', coalesce(v_name, 'لاعب'), 'message', coalesce(v_body, '')),
    '/community', 'reaction:' || new.post_id::text || ':' || new.user_id::text, new.user_id);
  return new;
end $$;

drop trigger if exists post_reactions_notify_after on public.post_reactions;
create trigger post_reactions_notify_after after insert on public.post_reactions
for each row execute function public.post_reactions_notify();

-- Challenge responses: the challenger hears accept or decline, once per challenge.
-- (The kind check and notification_category above were widened again for these two kinds.)

create or replace function public.game_challenges_responded()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_name text; v_link text;
begin
  if old.status = 'pending' and new.status in ('accepted', 'declined') then
    if exists (select 1 from public.user_blocks b
               where (b.blocker_id = new.challenger_id and b.blocked_id = new.opponent_id)
                  or (b.blocker_id = new.opponent_id and b.blocked_id = new.challenger_id)) then
      return new;
    end if;
    select coalesce(nullif(p.display_name, ''), 'لاعب') into v_name from public.profiles p where p.id = new.opponent_id;
    v_link := case when new.status = 'accepted' and new.game_id is not null
                   then '/play/online/' || new.game_id::text else '/friends' end;
    perform public.notify_internal(
      new.challenger_id,
      case when new.status = 'accepted' then 'challenge_accepted' else 'challenge_declined' end,
      jsonb_build_object('name', coalesce(v_name, 'لاعب')),
      v_link,
      'challenge-response:' || new.id::text || ':' || new.status,
      new.opponent_id);
  end if;
  return new;
end $$;

drop trigger if exists game_challenges_responded_after on public.game_challenges;
create trigger game_challenges_responded_after after update of status on public.game_challenges
for each row execute function public.game_challenges_responded();
