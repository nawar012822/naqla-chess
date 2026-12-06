-- Reading a thread also clears the bell for that conversation (additive; safe to re-run).
-- A direct message leaves a 'message' notification so the bell can tell you someone wrote. Reading
-- the thread meant the messages were marked read but that notification stayed unread, so the bell
-- kept a number for a conversation already on screen.
create or replace function public.dm_mark_read(p_thread uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $function$
declare me uuid := auth.uid(); t public.dm_threads%rowtype; other uuid; touched integer;
begin
  if me is null then raise exception 'sign in required' using errcode = '42501'; end if;
  select * into t from public.dm_threads where id = p_thread;
  if t.id is null or me not in (t.user_a, t.user_b) then raise exception 'not a participant' using errcode = '42501'; end if;
  other := case when me = t.user_a then t.user_b else t.user_a end;
  update public.dm_messages set read_at = now()
    where thread_id = p_thread and sender_id <> me and read_at is null;
  get diagnostics touched = row_count;
  update public.notifications set read_at = now()
    where user_id = me and kind = 'message' and read_at is null and sender_id = other;
  return touched;
end $function$;
