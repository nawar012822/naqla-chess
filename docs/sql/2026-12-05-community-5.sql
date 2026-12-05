-- Community: a shared game shows what it was on the card (commissioning 5.11 "مشاركة مباراة").
--
-- posts.game_id already existed and create_post already refused a game that is not the author's.
-- The feed now carries the two names and the result so the card can name the game without a second
-- request. Additive: two extra columns on the same function, nothing dropped.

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
  sticker text,
  game_label text,
  game_result text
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
         p.hidden, p.image_path, p.sticker,
         case when g.id is null then null
              else coalesce(nullif(g.white_name, ''), '?') || ' - ' || coalesce(nullif(g.black_name, ''), '?')
         end as game_label,
         g.result as game_result
  from public.posts p
  left join public.profiles pr on pr.id = p.author_id
  left join public.games g on g.id = p.game_id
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
