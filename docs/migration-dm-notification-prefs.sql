-- A direct message respects the recipient's notification settings (additive; safe to re-run).
-- Before this, dm_send inserted the notification row directly, so "mute everything" still let a DM
-- notification through, and the social switch was ignored. Moderation notices are unaffected: they
-- do not come through this function.
create or replace function public.dm_send(p_thread uuid, p_body text)
returns uuid
language plpgsql
security definer
set search_path = public
as $function$
declare me uuid := auth.uid(); t public.dm_threads%rowtype; other uuid; clean text; new_id uuid; my_name text;
begin
  if me is null then raise exception 'sign in required' using errcode = '42501'; end if;
  if public.is_suspended(me) then raise exception 'suspended' using errcode = '42501'; end if;
  select * into t from public.dm_threads where id = p_thread;
  if t.id is null then raise exception 'thread not found' using errcode = '22023'; end if;
  if me not in (t.user_a, t.user_b) then raise exception 'not a participant' using errcode = '42501'; end if;
  other := case when me = t.user_a then t.user_b else t.user_a end;
  if not public.dm_can_talk(me, other) then raise exception 'not allowed' using errcode = '42501'; end if;
  clean := btrim(coalesce(p_body, ''));
  if clean = '' then raise exception 'empty message' using errcode = '22023'; end if;
  if char_length(clean) > 2000 then raise exception 'message too long' using errcode = '22023'; end if;
  insert into public.dm_messages (thread_id, sender_id, body) values (p_thread, me, clean) returning id into new_id;
  update public.dm_threads set last_message_at = now() where id = p_thread;
  select coalesce(nullif(btrim(display_name), ''), 'لاعب') into my_name from public.profiles where id = me;
  -- The message itself always arrives; only the notification follows the recipient's settings.
  insert into public.notifications (user_id, kind, category, params, link, dedupe_key, sender_id)
    select other, 'message', 'social', jsonb_build_object('name', coalesce(my_name, 'لاعب')), '/messages', null, me
    where not coalesce((select p.muted from public.notification_prefs p where p.user_id = other), false)
      and coalesce((select p.social from public.notification_prefs p where p.user_id = other), true);
  return new_id;
end $function$;
