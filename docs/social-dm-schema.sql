-- NAQLA direct messages between friends (additive; safe to re-run).
-- Rules enforced in the database, not the browser: only the two participants can read a thread,
-- only friends can start one, and a block in either direction stops both sending and reading.

create table if not exists public.dm_threads (
  id uuid primary key default gen_random_uuid(),
  user_a uuid not null references auth.users (id) on delete cascade,
  user_b uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  last_message_at timestamptz not null default now(),
  constraint dm_threads_ordered check (user_a < user_b),
  constraint dm_threads_pair unique (user_a, user_b)
);
create index if not exists dm_threads_a_idx on public.dm_threads (user_a, last_message_at desc);
create index if not exists dm_threads_b_idx on public.dm_threads (user_b, last_message_at desc);

create table if not exists public.dm_messages (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.dm_threads (id) on delete cascade,
  sender_id uuid not null references auth.users (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now(),
  read_at timestamptz,
  hidden_by_sender boolean not null default false,
  hidden_by_recipient boolean not null default false
);
create index if not exists dm_messages_thread_idx on public.dm_messages (thread_id, created_at desc);
create index if not exists dm_messages_unread_idx on public.dm_messages (thread_id) where read_at is null;

alter table public.dm_threads enable row level security;
alter table public.dm_messages enable row level security;

drop policy if exists dm_threads_participant on public.dm_threads;
create policy dm_threads_participant on public.dm_threads
  for select using (auth.uid() = user_a or auth.uid() = user_b);

drop policy if exists dm_messages_participant on public.dm_messages;
create policy dm_messages_participant on public.dm_messages
  for select using (exists (
    select 1 from public.dm_threads t
    where t.id = thread_id and (auth.uid() = t.user_a or auth.uid() = t.user_b)
  ));

-- Writes go through the functions below only; no direct insert policy is granted.
revoke all on public.dm_threads from anon, authenticated;
revoke all on public.dm_messages from anon, authenticated;
grant select on public.dm_threads to authenticated;
grant select on public.dm_messages to authenticated;

/** True when these two may talk: friends, and neither side has blocked the other. */
create or replace function public.dm_can_talk(p_me uuid, p_other uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select p_me is not null and p_other is not null and p_me <> p_other
    and public.are_friends(p_me, p_other)
    and not public.is_blocked(p_me, p_other)
    and not public.is_blocked(p_other, p_me);
$$;
revoke all on function public.dm_can_talk(uuid, uuid) from public;
grant execute on function public.dm_can_talk(uuid, uuid) to authenticated;

/** Opens (or finds) the one thread between two friends. */
create or replace function public.dm_open_thread(p_other uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); a uuid; b uuid; found uuid;
begin
  if me is null then raise exception 'sign in required' using errcode = '42501'; end if;
  if not public.dm_can_talk(me, p_other) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  a := least(me, p_other); b := greatest(me, p_other);
  select id into found from public.dm_threads where user_a = a and user_b = b;
  if found is not null then return found; end if;
  insert into public.dm_threads (user_a, user_b) values (a, b)
    on conflict (user_a, user_b) do update set last_message_at = public.dm_threads.last_message_at
    returning id into found;
  return found;
end $$;
revoke all on function public.dm_open_thread(uuid) from public;
grant execute on function public.dm_open_thread(uuid) to authenticated;

/** Sends a message and tells the other side through the notifications table. */
create or replace function public.dm_send(p_thread uuid, p_body text)
returns uuid language plpgsql security definer set search_path = public as $$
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
  insert into public.notifications (user_id, kind, category, params, link, dedupe_key, sender_id)
    values (other, 'message', 'social', jsonb_build_object('name', coalesce(my_name, 'لاعب')), '/messages', null, me);
  return new_id;
end $$;
revoke all on function public.dm_send(uuid, text) from public;
grant execute on function public.dm_send(uuid, text) to authenticated;

/** Marks the other side's messages in a thread as read. */
create or replace function public.dm_mark_read(p_thread uuid)
returns integer language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); t public.dm_threads%rowtype; touched integer;
begin
  if me is null then raise exception 'sign in required' using errcode = '42501'; end if;
  select * into t from public.dm_threads where id = p_thread;
  if t.id is null or me not in (t.user_a, t.user_b) then raise exception 'not a participant' using errcode = '42501'; end if;
  update public.dm_messages set read_at = now()
    where thread_id = p_thread and sender_id <> me and read_at is null;
  get diagnostics touched = row_count;
  return touched;
end $$;
revoke all on function public.dm_mark_read(uuid) from public;
grant execute on function public.dm_mark_read(uuid) to authenticated;

/** Hides a message from my own view; the other participant keeps it. */
create or replace function public.dm_hide(p_message uuid)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); m public.dm_messages%rowtype; t public.dm_threads%rowtype;
begin
  if me is null then raise exception 'sign in required' using errcode = '42501'; end if;
  select * into m from public.dm_messages where id = p_message;
  if m.id is null then raise exception 'message not found' using errcode = '22023'; end if;
  select * into t from public.dm_threads where id = m.thread_id;
  if me not in (t.user_a, t.user_b) then raise exception 'not a participant' using errcode = '42501'; end if;
  if m.sender_id = me then
    update public.dm_messages set hidden_by_sender = true where id = p_message;
  else
    update public.dm_messages set hidden_by_recipient = true where id = p_message;
  end if;
end $$;
revoke all on function public.dm_hide(uuid) from public;
grant execute on function public.dm_hide(uuid) to authenticated;

/** My conversations: the other player, the last line, and how many I have not read. */
create or replace function public.dm_threads_list()
returns table (
  thread_id uuid, other_id uuid, other_name text, other_handle text,
  last_body text, last_at timestamptz, unread integer
) language sql stable security definer set search_path = public as $$
  with me as (select auth.uid() as id)
  select t.id,
         case when t.user_a = (select id from me) then t.user_b else t.user_a end,
         coalesce(nullif(btrim(p.display_name), ''), 'لاعب'),
         p.handle,
         (select m.body from public.dm_messages m
            where m.thread_id = t.id
              and not (case when m.sender_id = (select id from me) then m.hidden_by_sender else m.hidden_by_recipient end)
            order by m.created_at desc limit 1),
         t.last_message_at,
         (select count(*)::int from public.dm_messages m
            where m.thread_id = t.id and m.sender_id <> (select id from me) and m.read_at is null)
  from public.dm_threads t
  join public.profiles p on p.id = case when t.user_a = (select id from me) then t.user_b else t.user_a end
  where (select id from me) in (t.user_a, t.user_b)
  order by t.last_message_at desc;
$$;
revoke all on function public.dm_threads_list() from public;
grant execute on function public.dm_threads_list() to authenticated;

/** The lines in one thread, newest last, for a participant only. */
create or replace function public.dm_messages_list(p_thread uuid, p_limit integer default 60)
returns table (id uuid, sender_id uuid, body text, created_at timestamptz, read_at timestamptz)
language sql stable security definer set search_path = public as $$
  with me as (select auth.uid() as id), t as (
    select * from public.dm_threads where id = p_thread and (select id from me) in (user_a, user_b)
  )
  select m.id, m.sender_id, m.body, m.created_at, m.read_at
  from public.dm_messages m join t on t.id = m.thread_id
  where not (case when m.sender_id = (select id from me) then m.hidden_by_sender else m.hidden_by_recipient end)
  order by m.created_at desc
  limit greatest(1, least(coalesce(p_limit, 60), 200));
$$;
revoke all on function public.dm_messages_list(uuid, integer) from public;
grant execute on function public.dm_messages_list(uuid, integer) to authenticated;
