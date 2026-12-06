-- Topics give the feed a shape: every post sits in one, the chip row counts them from the data, and
-- the feed filters by one. Additive throughout: an existing post lands in 'general', and every
-- current call to community_feed or create_post keeps working with the same arguments.
alter table public.posts add column if not exists topic text not null default 'general';

do $do$
begin
  alter table public.posts
    add constraint posts_topic_check
    check (topic in ('general', 'games', 'analysis', 'beginners', 'tournaments'));
exception
  when duplicate_object then null;
end;
$do$;

create index if not exists posts_topic_created_idx on public.posts (topic, created_at desc);

-- The return type gains a column, so the old signature has to go before the new one is created.
drop function if exists public.community_feed(text, integer, timestamp with time zone);

create function public.community_feed(
  p_scope text default 'all',
  p_limit integer default 20,
  p_before timestamp with time zone default null,
  p_topic text default null
)
returns table(
  id uuid, author_id uuid, author_name text, author_handle text, body text, visibility text,
  game_id uuid, created_at timestamp with time zone, reactions integer, comments integer,
  my_reaction boolean, mine boolean, can_manage boolean, hidden boolean, image_path text,
  sticker text, game_label text, game_result text, topic text
)
language sql
stable
security definer
set search_path to 'public'
as $function$
  select p.id, p.author_id,
         coalesce(nullif(btrim(pr.display_name), ''), 'لاعب') as author_name,
         pr.handle as author_handle,
         p.body, p.visibility, p.game_id, p.created_at,
         (select count(*)::integer from public.post_reactions r where r.post_id = p.id) as reactions,
         (select count(*)::integer from public.post_comments c where c.post_id = p.id and not c.hidden) as comments,
         exists (select 1 from public.post_reactions r where r.post_id = p.id and r.user_id = auth.uid()) as my_reaction,
         (p.author_id = auth.uid()) as mine,
         (auth.uid() is not null and (p.author_id = auth.uid() or public.can_moderate())) as can_manage,
         p.hidden, p.image_path, p.sticker,
         case when g.id is null then null
              else coalesce(nullif(g.white_name, ''), '?') || ' - ' || coalesce(nullif(g.black_name, ''), '?')
         end as game_label,
         g.result as game_result,
         p.topic
  from public.posts p
  left join public.profiles pr on pr.id = p.author_id
  left join public.games g on g.id = p.game_id
  where (p_before is null or p.created_at < p_before)
    and (p_topic is null or p.topic = p_topic)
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
$function$;

create or replace function public.create_post(
  p_body text,
  p_visibility text default null,
  p_game_id uuid default null,
  p_image_path text default null,
  p_sticker text default null,
  p_topic text default 'general'
)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_me uuid := auth.uid();
  v_clean text := btrim(coalesce(p_body, ''));
  v_chosen text;
  v_topic text := coalesce(nullif(btrim(p_topic), ''), 'general');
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
  if v_topic not in ('general', 'games', 'analysis', 'beginners', 'tournaments') then
    raise exception 'unknown topic' using errcode = '22023';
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

  insert into public.posts (author_id, body, visibility, game_id, image_path, sticker, topic)
  values (v_me, v_clean, v_chosen, p_game_id, p_image_path, p_sticker, v_topic)
  returning id into v_id;

  return jsonb_build_object('id', v_id, 'topic', v_topic);
end;
$function$;

-- The chip row's numbers. Counted from the same posts the 'all' feed would show this viewer, so a
-- chip never promises a discussion the feed then hides.
create or replace function public.community_topics()
returns jsonb
language sql
stable
security definer
set search_path to 'public'
as $function$
  select coalesce(jsonb_agg(jsonb_build_object('topic', v.topic, 'count', v.n) order by v.ord), '[]'::jsonb)
  from (
    select v.topic, v.ord, count(p.id)::integer as n
    from (values ('general', 1), ('games', 2), ('analysis', 3), ('beginners', 4), ('tournaments', 5)) as v(topic, ord)
    left join public.posts p on p.topic = v.topic
      and (not p.hidden or public.can_moderate())
      and public.can_see_post(p.id, auth.uid())
      and not public.is_blocked_pair(p.author_id, auth.uid())
    group by v.topic, v.ord
  ) v;
$function$;

grant execute on function public.community_topics() to authenticated, anon;
