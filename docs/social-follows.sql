-- Following a player without friending them (spec 5.10: "متابعة اللاعبين أو إضافتهم كأصدقاء").
-- Additive only. Anyone may follow anyone except a blocked pair; the follower list itself is not
-- exposed, only counts and "am I following".

create table if not exists public.follows (
  follower_id uuid not null references auth.users (id) on delete cascade,
  followee_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, followee_id),
  check (follower_id <> followee_id)
);

alter table public.follows enable row level security;

drop policy if exists follows_read_own on public.follows;
create policy follows_read_own on public.follows
  for select using (follower_id = auth.uid());

drop policy if exists follows_insert_own on public.follows;
create policy follows_insert_own on public.follows
  for insert with check (
    follower_id = auth.uid()
    and not public.is_blocked(auth.uid(), followee_id)
    and not public.is_blocked(followee_id, auth.uid())
  );

drop policy if exists follows_delete_own on public.follows;
create policy follows_delete_own on public.follows
  for delete using (follower_id = auth.uid());

create or replace function public.follow_player(p_other uuid)
returns void
language plpgsql
security definer
set search_path to 'public'
as $fn$
begin
  if auth.uid() is null then raise exception 'not signed in' using errcode = '42501'; end if;
  if p_other = auth.uid() then raise exception 'cannot follow yourself' using errcode = '22023'; end if;
  if public.is_blocked(auth.uid(), p_other) or public.is_blocked(p_other, auth.uid()) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  insert into public.follows (follower_id, followee_id) values (auth.uid(), p_other)
  on conflict do nothing;
end;
$fn$;

create or replace function public.unfollow_player(p_other uuid)
returns void
language sql
security definer
set search_path to 'public'
as $fn$
  delete from public.follows where follower_id = auth.uid() and followee_id = p_other;
$fn$;

create or replace function public.follow_state(p_other uuid)
returns table (following boolean, followers integer, following_count integer)
language sql
stable
security definer
set search_path to 'public'
as $fn$
  select
    exists (select 1 from public.follows f where f.follower_id = auth.uid() and f.followee_id = p_other) as following,
    (select count(*)::integer from public.follows f where f.followee_id = p_other) as followers,
    (select count(*)::integer from public.follows f where f.follower_id = p_other) as following_count;
$fn$;

create or replace function public.following_feed(p_limit integer default 20, p_before timestamptz default null)
returns table (
  id uuid, author_id uuid, author_name text, body text, visibility text, game_id uuid,
  created_at timestamptz, reactions integer, comments integer, my_reaction boolean
)
language sql
stable
security definer
set search_path to 'public'
as $fn$
  select p.id, p.author_id,
         coalesce(nullif(btrim(pr.display_name), ''), 'لاعب') as author_name,
         p.body, p.visibility, p.game_id, p.created_at,
         (select count(*)::integer from public.post_reactions r where r.post_id = p.id) as reactions,
         (select count(*)::integer from public.post_comments c where c.post_id = p.id and not c.hidden) as comments,
         exists (select 1 from public.post_reactions r where r.post_id = p.id and r.user_id = auth.uid()) as my_reaction
  from public.posts p
  join public.profiles pr on pr.id = p.author_id
  where auth.uid() is not null
    and not p.hidden
    and p.visibility = 'public'
    and p.author_id in (select f.followee_id from public.follows f where f.follower_id = auth.uid())
    and (p_before is null or p.created_at < p_before)
    and not public.is_blocked(auth.uid(), p.author_id)
  order by p.created_at desc
  limit greatest(1, least(coalesce(p_limit, 20), 50));
$fn$;

revoke all on function public.follow_player(uuid) from public;
revoke all on function public.unfollow_player(uuid) from public;
grant execute on function public.follow_player(uuid) to authenticated;
grant execute on function public.unfollow_player(uuid) to authenticated;
grant execute on function public.follow_state(uuid) to anon, authenticated;
grant execute on function public.following_feed(integer, timestamptz) to authenticated;
