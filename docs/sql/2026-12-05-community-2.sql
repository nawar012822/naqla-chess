-- Community part 2 (commissioning 5.11): public chat rooms and the moderation tools that go with them.
--
-- Additive and backward compatible: the deployed frontend keeps working, nothing is dropped or
-- renamed. Every read and write goes through a security-definer function; the tables carry RLS and
-- no grants, so the browser can only do what these functions allow.
--
-- Rules enforced here, not in the page:
--   * a room must be active, a message is 1..500 characters, and one account may send at most
--     5 messages a minute per room;
--   * suspended and muted accounts cannot post, comment or chat;
--   * a hidden message is invisible to everyone except moderators;
--   * two blocked accounts never see each other's messages;
--   * only the author or a moderator deletes a message;
--   * only a moderator mutes, warns, or hides content, and every such action is written to audit_log.

-- ---------------------------------------------------------------------------
-- Muting (lighter than suspension: the account keeps reading, loses writing)
-- ---------------------------------------------------------------------------
alter table public.profiles add column if not exists chat_muted_until timestamptz;

create or replace function public.is_muted(p_user uuid)
returns boolean
language sql
stable security definer
set search_path = public
as $$
  select coalesce((select pr.chat_muted_until > now() from public.profiles pr where pr.id = p_user), false);
$$;

grant execute on function public.is_muted(uuid) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Rooms and messages
-- ---------------------------------------------------------------------------
create table if not exists public.chat_rooms (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name_ar text not null,
  name_en text not null,
  description_ar text,
  description_en text,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.chat_rooms enable row level security;

create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.chat_rooms(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now(),
  hidden boolean not null default false,
  hidden_reason text,
  hidden_by uuid references auth.users(id)
);

create index if not exists chat_messages_room_created_idx on public.chat_messages (room_id, created_at desc);
create index if not exists chat_messages_author_created_idx on public.chat_messages (author_id, created_at desc);

alter table public.chat_messages enable row level security;

insert into public.chat_rooms (slug, name_ar, name_en, description_ar, description_en, sort_order)
values
  ('general', 'الغرفة العامة', 'General', 'كلام الشطرنج اليومي: مباريات، نتايج، وأفكار.', 'Everyday chess talk: games, results and ideas.', 1),
  ('analysis', 'تحليل المباريات', 'Game analysis', 'انشر مباراة وحللها مع الناس خطوة بخطوة.', 'Share a game and work through it with people.', 2),
  ('beginners', 'أسئلة المبتدئين', 'Beginner questions', 'أي سؤال في الشطرنج، مفيش سؤال صغير.', 'Any chess question. No question is too small.', 3)
on conflict (slug) do nothing;

-- The room list: public, with how busy each room is, so the page can order them by life.
create or replace function public.chat_rooms_list()
returns table (id uuid, slug text, name_ar text, name_en text, description_ar text, description_en text, recent integer, last_at timestamptz)
language sql
stable security definer
set search_path = public
as $$
  select r.id, r.slug, r.name_ar, r.name_en, r.description_ar, r.description_en,
         (select count(*)::integer from public.chat_messages m
           where m.room_id = r.id and not m.hidden and m.created_at > now() - interval '24 hours') as recent,
         (select max(m.created_at) from public.chat_messages m
           where m.room_id = r.id and not m.hidden) as last_at
  from public.chat_rooms r
  where r.is_active
  order by r.sort_order, r.slug;
$$;

grant execute on function public.chat_rooms_list() to anon, authenticated;

-- Newest 40 by default, oldest-first for display. Hidden messages stay for moderators only.
create or replace function public.chat_messages_list(p_room uuid, p_before timestamptz default null, p_limit integer default 40)
returns table (id uuid, author_id uuid, author_name text, body text, created_at timestamptz, mine boolean, can_manage boolean, hidden boolean)
language sql
stable security definer
set search_path = public
as $$
  select * from (
    select m.id, m.author_id,
           coalesce(nullif(btrim(pr.display_name), ''), 'لاعب') as author_name,
           m.body, m.created_at,
           (m.author_id = auth.uid()) as mine,
           (auth.uid() is not null and (m.author_id = auth.uid() or public.can_moderate())) as can_manage,
           m.hidden
    from public.chat_messages m
    left join public.profiles pr on pr.id = m.author_id
    where m.room_id = p_room
      and (p_before is null or m.created_at < p_before)
      and (not m.hidden or public.can_moderate())
      and not public.is_blocked_pair(m.author_id, auth.uid())
    order by m.created_at desc
    limit greatest(1, least(coalesce(p_limit, 40), 100))
  ) sub
  order by sub.created_at asc;
$$;

grant execute on function public.chat_messages_list(uuid, timestamptz, integer) to anon, authenticated;

create or replace function public.send_chat_message(p_room uuid, p_body text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_clean text := btrim(coalesce(p_body, ''));
  v_recent integer;
  v_id uuid;
begin
  if v_me is null then raise exception 'sign in first' using errcode = '42501'; end if;
  if public.is_suspended(v_me) then raise exception 'suspended accounts cannot chat' using errcode = '42501'; end if;
  if public.is_muted(v_me) then raise exception 'your chat is muted for now' using errcode = '42501'; end if;
  if length(v_clean) < 1 then raise exception 'the message is empty' using errcode = '22023'; end if;
  if length(v_clean) > 500 then raise exception 'the message is too long' using errcode = '22023'; end if;
  if not exists (select 1 from public.chat_rooms r where r.id = p_room and r.is_active) then
    raise exception 'no such room' using errcode = 'P0002';
  end if;
  select count(*) into v_recent
    from public.chat_messages m
   where m.author_id = v_me and m.room_id = p_room and m.created_at > now() - interval '1 minute';
  if v_recent >= 5 then
    raise exception 'too many messages, slow down' using errcode = '54000';
  end if;
  insert into public.chat_messages (room_id, author_id, body) values (p_room, v_me, v_clean) returning id into v_id;
  return jsonb_build_object('id', v_id);
end;
$$;

revoke all on function public.send_chat_message(uuid, text) from public;
grant execute on function public.send_chat_message(uuid, text) to authenticated;

create or replace function public.delete_chat_message(p_message_id uuid, p_reason text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_msg public.chat_messages;
begin
  if v_me is null then raise exception 'sign in first' using errcode = '42501'; end if;
  select * into v_msg from public.chat_messages where id = p_message_id;
  if not found then raise exception 'no such message' using errcode = 'P0002'; end if;
  if not (v_msg.author_id = v_me or public.can_moderate()) then
    raise exception 'only the author or a moderator can delete this message' using errcode = '42501';
  end if;
  update public.chat_messages
     set hidden = true,
         hidden_reason = coalesce(nullif(btrim(coalesce(p_reason, '')), ''), case when v_msg.author_id = v_me then 'author' else 'moderation' end),
         hidden_by = v_me
   where id = p_message_id;
  if v_msg.author_id <> v_me then
    insert into public.audit_log(actor_id, action, target_user, detail)
    values (v_me, 'chat_message_hidden', v_msg.author_id, jsonb_build_object('id', p_message_id, 'reason', p_reason));
  end if;
  return jsonb_build_object('status', 'hidden');
end;
$$;

revoke all on function public.delete_chat_message(uuid, text) from public;
grant execute on function public.delete_chat_message(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Muted accounts also lose posts and comments, not just chat
-- ---------------------------------------------------------------------------
create or replace function public.create_post(p_body text, p_visibility text default null, p_game_id uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_clean text := btrim(coalesce(p_body, ''));
  v_chosen text;
  v_recent integer;
  v_id uuid;
begin
  if v_me is null then raise exception 'sign in first' using errcode = '42501'; end if;
  if public.is_suspended(v_me) then raise exception 'suspended accounts cannot post' using errcode = '42501'; end if;
  if public.is_muted(v_me) then raise exception 'muted accounts cannot post for now' using errcode = '42501'; end if;
  if length(v_clean) < 3 then raise exception 'the post is too short' using errcode = '22023'; end if;
  if length(v_clean) > 2000 then raise exception 'the post is too long' using errcode = '22023'; end if;

  v_chosen := coalesce(p_visibility, (select pp.visibility from public.profile_privacy pp where pp.user_id = v_me), 'public');
  if v_chosen not in ('public', 'friends', 'private') then
    raise exception 'unknown visibility' using errcode = '22023';
  end if;

  if p_game_id is not null and not exists (
    select 1 from public.games g where g.id = p_game_id and g.owner_id = v_me
  ) then
    raise exception 'you can only share your own game' using errcode = '42501';
  end if;

  select count(*) into v_recent from public.posts where author_id = v_me and created_at > now() - interval '1 hour';
  if v_recent >= 10 then
    raise exception 'too many posts in an hour' using errcode = '54000';
  end if;

  insert into public.posts (author_id, body, visibility, game_id) values (v_me, v_clean, v_chosen, p_game_id) returning id into v_id;
  return jsonb_build_object('id', v_id);
end;
$$;

create or replace function public.create_comment(p_post_id uuid, p_body text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_clean text := btrim(coalesce(p_body, ''));
  v_recent integer;
  v_id uuid;
begin
  if v_me is null then raise exception 'sign in first' using errcode = '42501'; end if;
  if public.is_suspended(v_me) then raise exception 'suspended accounts cannot comment' using errcode = '42501'; end if;
  if public.is_muted(v_me) then raise exception 'muted accounts cannot comment for now' using errcode = '42501'; end if;
  if length(v_clean) < 1 then raise exception 'the comment is empty' using errcode = '22023'; end if;
  if length(v_clean) > 800 then raise exception 'the comment is too long' using errcode = '22023'; end if;
  if not public.can_see_post(p_post_id, v_me) then
    raise exception 'this post is not available to you' using errcode = '42501';
  end if;
  select count(*) into v_recent from public.post_comments where author_id = v_me and created_at > now() - interval '1 hour';
  if v_recent >= 30 then
    raise exception 'too many comments in an hour' using errcode = '54000';
  end if;
  insert into public.post_comments (post_id, author_id, body) values (p_post_id, v_me, v_clean) returning id into v_id;
  return jsonb_build_object('id', v_id);
end;
$$;

-- ---------------------------------------------------------------------------
-- Moderation: one hide call for every kind of content, mute, warnings, queues
-- ---------------------------------------------------------------------------
create or replace function public.mod_set_content_hidden(target_kind text, target_id uuid, hide boolean, note text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
  v_owner uuid;
  v_mail text;
begin
  if not public.can_moderate() then raise exception 'forbidden' using errcode = '42501'; end if;
  if target_kind = 'game' then
    update public.games set hidden = hide, hidden_reason = case when hide then note else null end where id = target_id returning owner_id into v_owner;
  elsif target_kind = 'review' then
    update public.reviews set hidden = hide, hidden_reason = case when hide then note else null end where id = target_id returning owner_id into v_owner;
  elsif target_kind = 'post' then
    update public.posts set hidden = hide, hidden_reason = case when hide then note else null end where id = target_id returning author_id into v_owner;
  elsif target_kind = 'comment' then
    update public.post_comments set hidden = hide, hidden_reason = case when hide then note else null end where id = target_id returning author_id into v_owner;
  elsif target_kind = 'chat_message' then
    update public.chat_messages
       set hidden = hide, hidden_reason = case when hide then note else null end, hidden_by = v_actor
     where id = target_id returning author_id into v_owner;
  else
    raise exception 'unknown kind %', target_kind using errcode = '22023';
  end if;
  if v_owner is null then raise exception 'not found' using errcode = 'P0002'; end if;
  select u.email into v_mail from auth.users u where u.id = v_owner;
  insert into public.audit_log(actor_id, action, target_user, target_email, detail)
  values (v_actor, case when hide then 'content_hidden' else 'content_restored' end, v_owner, v_mail,
          jsonb_build_object('kind', target_kind, 'id', target_id, 'note', note));
end;
$$;

revoke all on function public.mod_set_content_hidden(text, uuid, boolean, text) from public;
grant execute on function public.mod_set_content_hidden(text, uuid, boolean, text) to authenticated;

-- The moderation queue: newest posts, comments and chat messages, next to games and reviews.
create or replace function public.mod_content_list(max_rows integer default 30)
returns table (kind text, id uuid, owner_email text, label text, created_at timestamptz, hidden boolean, reason text)
language plpgsql
stable security definer
set search_path = public
as $$
begin
  if not public.can_moderate() then raise exception 'forbidden' using errcode = '42501'; end if;
  return query
    select * from (
      select 'game'::text as kind, g.id, u.email::text as owner_email,
             coalesce(nullif(g.white_name,''),'?') || ' - ' || coalesce(nullif(g.black_name,''),'?') as label,
             g.created_at, g.hidden, g.hidden_reason as reason
      from public.games g left join auth.users u on u.id = g.owner_id
      union all
      select 'review'::text, r.id, u.email::text, r.plies::text || ' plies', r.created_at, r.hidden, r.hidden_reason
      from public.reviews r left join auth.users u on u.id = r.owner_id
      union all
      select 'post'::text, p.id, u.email::text, left(p.body, 80), p.created_at, p.hidden, p.hidden_reason
      from public.posts p left join auth.users u on u.id = p.author_id
      union all
      select 'comment'::text, c.id, u.email::text, left(c.body, 80), c.created_at, c.hidden, c.hidden_reason
      from public.post_comments c left join auth.users u on u.id = c.author_id
      union all
      select 'chat_message'::text, m.id, u.email::text, left(m.body, 80), m.created_at, m.hidden, m.hidden_reason
      from public.chat_messages m left join auth.users u on u.id = m.author_id
    ) sub
    order by sub.created_at desc
    limit max_rows;
end;
$$;

revoke all on function public.mod_content_list(integer) from public;
grant execute on function public.mod_content_list(integer) to authenticated;

-- Mute: reading stays, writing stops until the clock runs out.
create or replace function public.mod_mute_user(p_email text, p_minutes integer, p_note text default null)
returns timestamptz
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
  v_target uuid;
  v_until timestamptz;
begin
  if not public.can_moderate() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_minutes is null or p_minutes < 1 or p_minutes > 43200 then
    raise exception 'the mute must be between 1 minute and 30 days' using errcode = '22023';
  end if;
  select u.id into v_target from auth.users u where lower(u.email) = lower(btrim(coalesce(p_email, '')));
  if v_target is null then raise exception 'no account with that email' using errcode = 'P0002'; end if;
  if v_target = v_actor then raise exception 'you cannot mute yourself' using errcode = '22023'; end if;
  if exists (select 1 from public.user_roles ur where ur.user_id = v_target and ur.role = 'owner')
     and not public.has_role(array['owner']) then
    raise exception 'only the owner can mute the owner' using errcode = '42501';
  end if;
  v_until := now() + make_interval(mins => p_minutes);
  update public.profiles set chat_muted_until = v_until, updated_at = now() where id = v_target;
  if not found then raise exception 'no profile for that account' using errcode = 'P0002'; end if;
  insert into public.audit_log(actor_id, action, target_user, target_email, detail)
  values (v_actor, 'user_muted', v_target, p_email, jsonb_build_object('until', v_until, 'minutes', p_minutes, 'note', p_note));
  insert into public.notifications (user_id, kind, category, params, link)
  values (v_target, 'moderation_mute', 'moderation',
          jsonb_build_object('until', v_until, 'note', coalesce(p_note, '')), '/community');
  return v_until;
end;
$$;

revoke all on function public.mod_mute_user(text, integer, text) from public;
grant execute on function public.mod_mute_user(text, integer, text) to authenticated;

create or replace function public.mod_unmute_user(p_email text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
  v_target uuid;
begin
  if not public.can_moderate() then raise exception 'forbidden' using errcode = '42501'; end if;
  select u.id into v_target from auth.users u where lower(u.email) = lower(btrim(coalesce(p_email, '')));
  if v_target is null then raise exception 'no account with that email' using errcode = 'P0002'; end if;
  update public.profiles set chat_muted_until = null, updated_at = now() where id = v_target;
  insert into public.audit_log(actor_id, action, target_user, target_email, detail)
  values (v_actor, 'user_unmuted', v_target, p_email, '{}'::jsonb);
end;
$$;

revoke all on function public.mod_unmute_user(text) from public;
grant execute on function public.mod_unmute_user(text) to authenticated;

-- A warning reaches the person as a notification and stays in the record.
create or replace function public.mod_warn_user(p_email text, p_message text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
  v_target uuid;
  v_clean text := btrim(coalesce(p_message, ''));
  v_id uuid;
begin
  if not public.can_moderate() then raise exception 'forbidden' using errcode = '42501'; end if;
  if length(v_clean) < 3 then raise exception 'the warning is too short' using errcode = '22023'; end if;
  if length(v_clean) > 500 then raise exception 'the warning is too long' using errcode = '22023'; end if;
  select u.id into v_target from auth.users u where lower(u.email) = lower(btrim(coalesce(p_email, '')));
  if v_target is null then raise exception 'no account with that email' using errcode = 'P0002'; end if;
  if v_target = v_actor then raise exception 'you cannot warn yourself' using errcode = '22023'; end if;
  insert into public.notifications (user_id, kind, category, params, link)
  values (v_target, 'moderation_warning', 'moderation', jsonb_build_object('message', v_clean), '/community')
  returning id into v_id;
  insert into public.audit_log(actor_id, action, target_user, target_email, detail)
  values (v_actor, 'user_warned', v_target, p_email, jsonb_build_object('message', v_clean, 'notification', v_id));
  return v_id;
end;
$$;

revoke all on function public.mod_warn_user(text, text) from public;
grant execute on function public.mod_warn_user(text, text) to authenticated;

create or replace function public.mod_warnings_list(max_rows integer default 30)
returns table (id uuid, target_email text, message text, actor_email text, created_at timestamptz)
language plpgsql
stable security definer
set search_path = public
as $$
begin
  if not public.can_moderate() then raise exception 'forbidden' using errcode = '42501'; end if;
  return query
    select n.id, u.email::text, coalesce(n.params ->> 'message', ''), a.email::text, n.created_at
    from public.notifications n
    left join auth.users u on u.id = n.user_id
    left join public.audit_log l on l.target_user = n.user_id and l.action = 'user_warned' and (l.detail ->> 'notification')::uuid = n.id
    left join auth.users a on a.id = l.actor_id
    where n.kind = 'moderation_warning'
    order by n.created_at desc
    limit greatest(1, least(coalesce(max_rows, 30), 100));
end;
$$;

revoke all on function public.mod_warnings_list(integer) from public;
grant execute on function public.mod_warnings_list(integer) to authenticated;
