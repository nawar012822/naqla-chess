-- Community part 3 (commissioning 5.11): a picture or a sticker in posts, comments and chat.
--
-- Free storage only: the same Supabase Storage project that already holds avatars, a separate
-- `community` bucket with the same limits (public read, 2 MB, png/jpeg/webp, writes only inside
-- your own folder). Stickers are built-in SVG files shipped with the app, so they cost nothing and
-- need no upload; only the sticker code is stored.
--
-- Moderation keeps working the same way: hiding a post, comment or message hides the picture with
-- it, because the media lives on the row.
--
-- Additive: new nullable columns, new bucket, new policies. The old function signatures are
-- dropped and recreated with defaulted extra arguments, so old calls keep working.

-- ---------------------------------------------------------------------------
-- Storage: the community bucket and its policies
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('community', 'community', true, 2097152, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do nothing;

drop policy if exists "community images are written by their owner" on storage.objects;
create policy "community images are written by their owner"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'community' and (storage.foldername(name))[1] = (auth.uid())::text);

drop policy if exists "community images are readable by anyone" on storage.objects;
create policy "community images are readable by anyone"
  on storage.objects for select
  using (bucket_id = 'community');

drop policy if exists "community images are deleted by their owner" on storage.objects;
create policy "community images are deleted by their owner"
  on storage.objects for delete to authenticated
  using (bucket_id = 'community' and (storage.foldername(name))[1] = (auth.uid())::text);

-- ---------------------------------------------------------------------------
-- Stickers: the built-in set, by code
-- ---------------------------------------------------------------------------
create table if not exists public.community_stickers (
  code text primary key,
  label_ar text not null,
  label_en text not null,
  sort_order integer not null default 0
);

alter table public.community_stickers enable row level security;

insert into public.community_stickers (code, label_ar, label_en, sort_order) values
  ('pawn', 'بيدق', 'Pawn', 1),
  ('knight', 'حصان', 'Knight', 2),
  ('queen', 'ملكة', 'Queen', 3),
  ('check', 'كش ملك', 'Check', 4),
  ('nice', 'تحفة', 'Nice', 5),
  ('gg', 'لعبة حلوة', 'Good game', 6),
  ('fire', 'حماس', 'Fire', 7),
  ('think', 'بفكر', 'Thinking', 8)
on conflict (code) do nothing;

create or replace function public.community_stickers_list()
returns table (code text, label_ar text, label_en text, sort_order integer)
language sql
stable security definer
set search_path = public
as $$
  select s.code, s.label_ar, s.label_en, s.sort_order
  from public.community_stickers s
  order by s.sort_order, s.code;
$$;

grant execute on function public.community_stickers_list() to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Media columns
-- ---------------------------------------------------------------------------
alter table public.posts add column if not exists image_path text;
alter table public.posts add column if not exists sticker text;
alter table public.post_comments add column if not exists image_path text;
alter table public.post_comments add column if not exists sticker text;
alter table public.chat_messages add column if not exists image_path text;
alter table public.chat_messages add column if not exists sticker text;

-- A path is only accepted inside the sender's own folder, and only for a real sticker code.
create or replace function public.community_media_ok(p_owner uuid, p_path text, p_sticker text)
returns boolean
language sql
stable security definer
set search_path = public
as $$
  select (p_path is null or (length(p_path) between 8 and 300 and p_path like (p_owner::text || '/%')))
     and (p_sticker is null or exists (select 1 from public.community_stickers s where s.code = p_sticker));
$$;

-- ---------------------------------------------------------------------------
-- Writing with media: body may be empty when a picture or a sticker says it
-- ---------------------------------------------------------------------------
drop function if exists public.create_post(text, text, uuid);
create or replace function public.create_post(p_body text, p_visibility text default null, p_game_id uuid default null, p_image_path text default null, p_sticker text default null)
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
  if not public.community_media_ok(v_me, p_image_path, p_sticker) then
    raise exception 'that attachment is not allowed' using errcode = '22023';
  end if;
  if length(v_clean) < 3 and p_image_path is null and p_sticker is null then
    raise exception 'the post is too short' using errcode = '22023';
  end if;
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

  insert into public.posts (author_id, body, visibility, game_id, image_path, sticker)
  values (v_me, v_clean, v_chosen, p_game_id, p_image_path, p_sticker)
  returning id into v_id;

  return jsonb_build_object('id', v_id);
end;
$$;

revoke all on function public.create_post(text, text, uuid, text, text) from public;
grant execute on function public.create_post(text, text, uuid, text, text) to authenticated;

drop function if exists public.create_comment(uuid, text);
create or replace function public.create_comment(p_post_id uuid, p_body text, p_image_path text default null, p_sticker text default null)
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
  if not public.community_media_ok(v_me, p_image_path, p_sticker) then
    raise exception 'that attachment is not allowed' using errcode = '22023';
  end if;
  if length(v_clean) < 1 and p_image_path is null and p_sticker is null then
    raise exception 'the comment is empty' using errcode = '22023';
  end if;
  if length(v_clean) > 800 then raise exception 'the comment is too long' using errcode = '22023'; end if;
  if not public.can_see_post(p_post_id, v_me) then
    raise exception 'this post is not available to you' using errcode = '42501';
  end if;
  select count(*) into v_recent from public.post_comments where author_id = v_me and created_at > now() - interval '1 hour';
  if v_recent >= 30 then
    raise exception 'too many comments in an hour' using errcode = '54000';
  end if;
  insert into public.post_comments (post_id, author_id, body, image_path, sticker)
  values (p_post_id, v_me, v_clean, p_image_path, p_sticker)
  returning id into v_id;
  return jsonb_build_object('id', v_id);
end;
$$;

revoke all on function public.create_comment(uuid, text, text, text) from public;
grant execute on function public.create_comment(uuid, text, text, text) to authenticated;

drop function if exists public.send_chat_message(uuid, text);
create or replace function public.send_chat_message(p_room uuid, p_body text, p_image_path text default null, p_sticker text default null)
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
  if not public.community_media_ok(v_me, p_image_path, p_sticker) then
    raise exception 'that attachment is not allowed' using errcode = '22023';
  end if;
  if length(v_clean) < 1 and p_image_path is null and p_sticker is null then
    raise exception 'the message is empty' using errcode = '22023';
  end if;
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
  insert into public.chat_messages (room_id, author_id, body, image_path, sticker)
  values (p_room, v_me, v_clean, p_image_path, p_sticker)
  returning id into v_id;
  return jsonb_build_object('id', v_id);
end;
$$;

revoke all on function public.send_chat_message(uuid, text, text, text) from public;
grant execute on function public.send_chat_message(uuid, text, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Reading with media
-- ---------------------------------------------------------------------------
drop function if exists public.community_feed(text, integer, timestamptz);
create or replace function public.community_feed(
  p_scope text default 'all',
  p_limit integer default 20,
  p_before timestamptz default null
)
returns table (
  id uuid,
  author_id uuid,
  author_name text,
  author_handle text,
  body text,
  visibility text,
  game_id uuid,
  created_at timestamptz,
  reactions integer,
  comments integer,
  my_reaction boolean,
  mine boolean,
  can_manage boolean,
  hidden boolean,
  image_path text,
  sticker text
)
language sql
stable security definer
set search_path = public
as $$
  select p.id, p.author_id,
         coalesce(nullif(btrim(pr.display_name), ''), 'لاعب') as author_name,
         pr.handle as author_handle,
         p.body, p.visibility, p.game_id, p.created_at,
         (select count(*)::integer from public.post_reactions r where r.post_id = p.id) as reactions,
         (select count(*)::integer from public.post_comments c where c.post_id = p.id and not c.hidden) as comments,
         exists (select 1 from public.post_reactions r where r.post_id = p.id and r.user_id = auth.uid()) as my_reaction,
         (p.author_id = auth.uid()) as mine,
         (auth.uid() is not null and (p.author_id = auth.uid() or public.can_moderate())) as can_manage,
         p.hidden, p.image_path, p.sticker
  from public.posts p
  left join public.profiles pr on pr.id = p.author_id
  where (p_before is null or p.created_at < p_before)
    and (not p.hidden or public.can_moderate())
    and public.can_see_post(p.id, auth.uid())
    and not public.is_blocked_pair(p.author_id, auth.uid())
    and case coalesce(p_scope, 'all')
      when 'friends' then (p.author_id = auth.uid() or public.are_friends(p.author_id, auth.uid()))
      when 'mine' then p.author_id = auth.uid()
      else true
    end
  order by p.created_at desc
  limit greatest(1, least(coalesce(p_limit, 20), 50));
$$;

grant execute on function public.community_feed(text, integer, timestamptz) to anon, authenticated;

drop function if exists public.post_comments_list(uuid);
create or replace function public.post_comments_list(p_post_id uuid)
returns table (id uuid, author_id uuid, author_name text, body text, created_at timestamptz, mine boolean, can_manage boolean, image_path text, sticker text)
language sql
stable security definer
set search_path = public
as $$
  select c.id, c.author_id,
         coalesce(nullif(btrim(pr.display_name), ''), 'لاعب') as author_name,
         c.body, c.created_at,
         (c.author_id = auth.uid()) as mine,
         (auth.uid() is not null and (c.author_id = auth.uid() or public.can_moderate())) as can_manage,
         c.image_path, c.sticker
  from public.post_comments c
  left join public.profiles pr on pr.id = c.author_id
  where c.post_id = p_post_id
    and (not c.hidden or public.can_moderate())
    and public.can_see_post(p_post_id, auth.uid())
  order by c.created_at asc
  limit 200;
$$;

grant execute on function public.post_comments_list(uuid) to anon, authenticated;

drop function if exists public.chat_messages_list(uuid, timestamptz, integer);
create or replace function public.chat_messages_list(p_room uuid, p_before timestamptz default null, p_limit integer default 40)
returns table (id uuid, author_id uuid, author_name text, body text, created_at timestamptz, mine boolean, can_manage boolean, hidden boolean, image_path text, sticker text)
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
           m.hidden, m.image_path, m.sticker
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

-- The moderation queue labels a media-only row by what it carries.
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
      select 'post'::text, p.id, u.email::text,
             coalesce(nullif(left(p.body, 80), ''), case when p.image_path is not null then '[صورة]' else '[ملصق]' end),
             p.created_at, p.hidden, p.hidden_reason
      from public.posts p left join auth.users u on u.id = p.author_id
      union all
      select 'comment'::text, c.id, u.email::text,
             coalesce(nullif(left(c.body, 80), ''), case when c.image_path is not null then '[صورة]' else '[ملصق]' end),
             c.created_at, c.hidden, c.hidden_reason
      from public.post_comments c left join auth.users u on u.id = c.author_id
      union all
      select 'chat_message'::text, m.id, u.email::text,
             coalesce(nullif(left(m.body, 80), ''), case when m.image_path is not null then '[صورة]' else '[ملصق]' end),
             m.created_at, m.hidden, m.hidden_reason
      from public.chat_messages m left join auth.users u on u.id = m.author_id
    ) sub
    order by sub.created_at desc
    limit max_rows;
end;
$$;

revoke all on function public.mod_content_list(integer) from public;
grant execute on function public.mod_content_list(integer) to authenticated;
