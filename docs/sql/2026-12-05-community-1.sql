-- Community (commissioning document 5.11): posts, comments and reactions, with the privacy,
-- blocking and moderation rules the document asks for.
--
-- Additive and safe to re-run. Tables carry row level security with no policies and no grants:
-- the browser reaches them only through the functions below.
--
-- Published rules this file implements:
--   * a post is public, friends-only or private; a new post takes the author's profile visibility;
--   * friends-only posts are visible to the author and to their friends;
--   * a blocked pair sees nothing of each other, in either direction;
--   * only the author edits or deletes their own post or comment; moderators can hide, and a hidden
--     item is kept for the record instead of being erased;
--   * rate limits: 10 posts and 30 comments per hour, which is what stops a flood;
--   * abuse reports reuse the existing reports queue (submit_report already accepts post/comment).

create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references auth.users (id) on delete cascade,
  body text not null,
  visibility text not null default 'public' check (visibility in ('public', 'friends', 'private')),
  game_id uuid references public.games (id) on delete set null,
  hidden boolean not null default false,
  hidden_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint posts_body_length check (length(btrim(body)) between 3 and 2000)
);

create index if not exists posts_created_idx on public.posts (created_at desc);
create index if not exists posts_author_idx on public.posts (author_id, created_at desc);

drop trigger if exists posts_touch_updated_at on public.posts;
create trigger posts_touch_updated_at
  before update on public.posts
  for each row execute function public.touch_updated_at();

alter table public.posts enable row level security;
revoke all on public.posts from anon, authenticated;

create table if not exists public.post_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts (id) on delete cascade,
  author_id uuid not null references auth.users (id) on delete cascade,
  body text not null,
  hidden boolean not null default false,
  hidden_reason text,
  created_at timestamptz not null default now(),
  constraint post_comments_body_length check (length(btrim(body)) between 1 and 800)
);

create index if not exists post_comments_post_idx on public.post_comments (post_id, created_at);

alter table public.post_comments enable row level security;
revoke all on public.post_comments from anon, authenticated;

create table if not exists public.post_reactions (
  post_id uuid not null references public.posts (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

alter table public.post_reactions enable row level security;
revoke all on public.post_reactions from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Relationships, read from the tables the social track already owns.
-- ---------------------------------------------------------------------------
drop function if exists public.are_friends(uuid, uuid);
drop function if exists public.is_blocked_pair(uuid, uuid);

create or replace function public.are_friends(v_a uuid, v_b uuid)
returns boolean
language sql
stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.friendships f
    where (f.user_a = v_a and f.user_b = v_b) or (f.user_a = v_b and f.user_b = v_a)
  );
$$;

create or replace function public.is_blocked_pair(v_a uuid, v_b uuid)
returns boolean
language sql
stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.user_blocks bl
    where (bl.blocker_id = v_a and bl.blocked_id = v_b) or (bl.blocker_id = v_b and bl.blocked_id = v_a)
  );
$$;

-- Can this viewer read this post at all?
create or replace function public.can_see_post(p_post_id uuid, p_viewer uuid)
returns boolean
language sql
stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.posts p
    where p.id = p_post_id
      and (not p.hidden or public.can_moderate())
      and (
        p.author_id = p_viewer
        or p.visibility = 'public'
        or (p.visibility = 'friends' and p_viewer is not null and public.are_friends(p.author_id, p_viewer))
      )
      and (p_viewer is null or not public.is_blocked_pair(p.author_id, p_viewer))
  );
$$;

grant execute on function public.are_friends(uuid, uuid) to authenticated;
grant execute on function public.is_blocked_pair(uuid, uuid) to authenticated;
grant execute on function public.can_see_post(uuid, uuid) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- The feed. Signed-out visitors see public posts only; signed-in people also see friends-only
-- posts from their friends and their own private ones.
-- ---------------------------------------------------------------------------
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
  hidden boolean
)
language sql
stable security definer
set search_path = public
as $$
  select p.id, p.author_id,
         coalesce(nullif(btrim(pr.display_name), ''), 'لاعب') as author_name,
         pr.handle,
         p.body, p.visibility, p.game_id, p.created_at,
         (select count(*)::int from public.post_reactions r where r.post_id = p.id) as reactions,
         (select count(*)::int from public.post_comments c where c.post_id = p.id and not c.hidden) as comments,
         (auth.uid() is not null and exists (select 1 from public.post_reactions r where r.post_id = p.id and r.user_id = auth.uid())) as my_reaction,
         (p.author_id = auth.uid()) as mine,
         (auth.uid() is not null and (p.author_id = auth.uid() or public.can_moderate())) as can_manage,
         p.hidden
  from public.posts p
  left join public.profiles pr on pr.id = p.author_id
  where (not p.hidden or public.can_moderate())
    and (auth.uid() is null or not public.is_blocked_pair(p.author_id, auth.uid()))
    and (p_before is null or p.created_at < p_before)
    and case
      when auth.uid() is null then p.visibility = 'public'
      else (
        p.author_id = auth.uid()
        or p.visibility = 'public'
        or (p.visibility = 'friends' and public.are_friends(p.author_id, auth.uid()))
      )
    end
    and case coalesce(p_scope, 'all')
      when 'friends' then (p.author_id = auth.uid() or public.are_friends(p.author_id, auth.uid()))
      when 'mine' then p.author_id = auth.uid()
      else true
    end
  order by p.created_at desc
  limit greatest(1, least(coalesce(p_limit, 20), 50));
$$;

grant execute on function public.community_feed(text, integer, timestamptz) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Write a post. The visibility defaults to the author's profile visibility.
-- ---------------------------------------------------------------------------
create or replace function public.create_post(
  p_body text,
  p_visibility text default null,
  p_game_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  clean text := btrim(coalesce(p_body, ''));
  chosen text;
  recent integer;
  new_id uuid;
begin
  if me is null then raise exception 'sign in first' using errcode = '42501'; end if;
  if public.is_suspended(me) then raise exception 'suspended accounts cannot post' using errcode = '42501'; end if;
  if length(clean) < 3 then raise exception 'the post is too short' using errcode = '22023'; end if;
  if length(clean) > 2000 then raise exception 'the post is too long' using errcode = '22023'; end if;

  chosen := coalesce(p_visibility, (select pp.visibility from public.profile_privacy pp where pp.user_id = me), 'public');
  if chosen not in ('public', 'friends', 'private') then
    raise exception 'unknown visibility' using errcode = '22023';
  end if;

  if p_game_id is not null and not exists (
    select 1 from public.games g where g.id = p_game_id and g.owner_id = me
  ) then
    raise exception 'you can only share your own game' using errcode = '42501';
  end if;

  select count(*) into recent from public.posts where author_id = me and created_at > now() - interval '1 hour';
  if recent >= 10 then
    raise exception 'too many posts in an hour' using errcode = '54000';
  end if;

  insert into public.posts (author_id, body, visibility, game_id)
  values (me, clean, chosen, p_game_id)
  returning id into new_id;

  return jsonb_build_object('id', new_id);
end;
$$;

revoke all on function public.create_post(text, text, uuid) from public;
grant execute on function public.create_post(text, text, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Delete a post. The author hides their own; a moderator hides it for the record.
-- ---------------------------------------------------------------------------
create or replace function public.delete_post(p_post_id uuid, p_reason text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  p public.posts;
  by_moderator boolean;
begin
  if me is null then raise exception 'sign in first' using errcode = '42501'; end if;
  select * into p from public.posts where id = p_post_id;
  if not found then raise exception 'no such post' using errcode = 'P0002'; end if;
  by_moderator := public.can_moderate();
  if not (p.author_id = me or by_moderator) then
    raise exception 'only the author or a moderator can delete this post' using errcode = '42501';
  end if;
  update public.posts
    set hidden = true,
        hidden_reason = coalesce(nullif(btrim(coalesce(p_reason, '')), ''), case when p.author_id = me then 'author' else 'moderation' end)
    where id = p_post_id;
  if by_moderator and p.author_id <> me then
    insert into public.audit_log (actor_id, action, target_user, detail)
    values (me, 'post_hidden', p.author_id, jsonb_build_object('post', p_post_id, 'reason', p_reason));
  end if;
  return jsonb_build_object('status', 'hidden');
end;
$$;

revoke all on function public.delete_post(uuid, text) from public;
grant execute on function public.delete_post(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Comments
-- ---------------------------------------------------------------------------
create or replace function public.create_comment(p_post_id uuid, p_body text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  clean text := btrim(coalesce(p_body, ''));
  recent integer;
  new_id uuid;
begin
  if me is null then raise exception 'sign in first' using errcode = '42501'; end if;
  if public.is_suspended(me) then raise exception 'suspended accounts cannot comment' using errcode = '42501'; end if;
  if length(clean) < 1 then raise exception 'the comment is empty' using errcode = '22023'; end if;
  if length(clean) > 800 then raise exception 'the comment is too long' using errcode = '22023'; end if;
  if not public.can_see_post(p_post_id, me) then
    raise exception 'this post is not available to you' using errcode = '42501';
  end if;
  select count(*) into recent from public.post_comments where author_id = me and created_at > now() - interval '1 hour';
  if recent >= 30 then
    raise exception 'too many comments in an hour' using errcode = '54000';
  end if;
  insert into public.post_comments (post_id, author_id, body) values (p_post_id, me, clean) returning id into new_id;
  return jsonb_build_object('id', new_id);
end;
$$;

revoke all on function public.create_comment(uuid, text) from public;
grant execute on function public.create_comment(uuid, text) to authenticated;

create or replace function public.delete_comment(p_comment_id uuid, p_reason text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  c public.post_comments;
begin
  if me is null then raise exception 'sign in first' using errcode = '42501'; end if;
  select * into c from public.post_comments where id = p_comment_id;
  if not found then raise exception 'no such comment' using errcode = 'P0002'; end if;
  if not (c.author_id = me or public.can_moderate()) then
    raise exception 'only the author or a moderator can delete this comment' using errcode = '42501';
  end if;
  update public.post_comments
    set hidden = true,
        hidden_reason = coalesce(nullif(btrim(coalesce(p_reason, '')), ''), case when c.author_id = me then 'author' else 'moderation' end)
    where id = p_comment_id;
  return jsonb_build_object('status', 'hidden');
end;
$$;

revoke all on function public.delete_comment(uuid, text) from public;
grant execute on function public.delete_comment(uuid, text) to authenticated;

create or replace function public.post_comments_list(p_post_id uuid)
returns table (id uuid, author_id uuid, author_name text, body text, created_at timestamptz, mine boolean, can_manage boolean)
language sql
stable security definer
set search_path = public
as $$
  select c.id, c.author_id,
         coalesce(nullif(btrim(pr.display_name), ''), 'لاعب') as author_name,
         c.body, c.created_at,
         (c.author_id = auth.uid()) as mine,
         (auth.uid() is not null and (c.author_id = auth.uid() or public.can_moderate())) as can_manage
  from public.post_comments c
  left join public.profiles pr on pr.id = c.author_id
  where c.post_id = p_post_id
    and (not c.hidden or public.can_moderate())
    and public.can_see_post(p_post_id, auth.uid())
  order by c.created_at asc
  limit 200;
$$;

grant execute on function public.post_comments_list(uuid) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Reactions
-- ---------------------------------------------------------------------------
create or replace function public.like_post(p_post_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'sign in first' using errcode = '42501'; end if;
  if not public.can_see_post(p_post_id, me) then
    raise exception 'this post is not available to you' using errcode = '42501';
  end if;
  insert into public.post_reactions (post_id, user_id) values (p_post_id, me) on conflict do nothing;
  return jsonb_build_object('liked', true);
end;
$$;

create or replace function public.unlike_post(p_post_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'sign in first' using errcode = '42501'; end if;
  delete from public.post_reactions where post_id = p_post_id and user_id = me;
  return jsonb_build_object('liked', false);
end;
$$;

revoke all on function public.like_post(uuid) from public;
revoke all on function public.unlike_post(uuid) from public;
grant execute on function public.like_post(uuid) to authenticated;
grant execute on function public.unlike_post(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Moderation: the existing hide function learns about posts and comments, so a reported post can
-- be hidden from the same admin screen as a game or a review.
-- ---------------------------------------------------------------------------
create or replace function public.mod_set_content_hidden(target_kind text, target_id uuid, hide boolean, note text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare actor uuid := auth.uid(); owner uuid; mail text;
begin
  if not public.can_moderate() then raise exception 'forbidden' using errcode = '42501'; end if;
  if target_kind = 'game' then
    update public.games set hidden = hide, hidden_reason = case when hide then note else null end where id = target_id returning owner_id into owner;
  elsif target_kind = 'review' then
    update public.reviews set hidden = hide, hidden_reason = case when hide then note else null end where id = target_id returning owner_id into owner;
  elsif target_kind = 'post' then
    update public.posts set hidden = hide, hidden_reason = case when hide then note else null end where id = target_id returning author_id into owner;
  elsif target_kind = 'comment' then
    update public.post_comments set hidden = hide, hidden_reason = case when hide then note else null end where id = target_id returning author_id into owner;
  else
    raise exception 'unknown kind %', target_kind using errcode = '22023';
  end if;
  if owner is null then raise exception 'not found' using errcode = 'P0002'; end if;
  select u.email into mail from auth.users u where u.id = owner;
  insert into public.audit_log(actor_id, action, target_user, target_email, detail)
  values (actor, case when hide then 'content_hidden' else 'content_restored' end, owner, mail,
          jsonb_build_object('kind', target_kind, 'id', target_id, 'note', note));
end $$;

revoke all on function public.mod_set_content_hidden(text, uuid, boolean, text) from public;
grant execute on function public.mod_set_content_hidden(text, uuid, boolean, text) to authenticated;
