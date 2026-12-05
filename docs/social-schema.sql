-- NAQLA social graph (5.6 friend invites, 5.7 friends ranking, 5.11 community, 5.14 public
-- profile): friend requests, friendships, blocks, friend challenges, privacy and the read-only
-- surfaces other players see.
--
-- Additive only. Nothing existing is dropped, altered or rewritten, and every statement is safe
-- to run twice. Apply with the project's management API or the Supabase SQL editor.
--
-- Rules this schema follows:
--   * row level security scopes every write to auth.uid(); a player can only act as themselves;
--   * consent is enforced in the database: only the recipient can accept or decline a request,
--     and a friendship row can only be created by the accept path, never by the browser;
--   * a block clears the friendship and any waiting request in both directions, and blocks new
--     requests and challenges;
--   * notifications reuse public.emit_notification with the kinds that already exist
--     (friend_request, friend_accepted, challenge), so the notifications screen renders them
--     without new code;
--   * the public surfaces are views over deliberately chosen columns, never a loosened policy on
--     public.profiles.

-- ---------------------------------------------------------------------------
-- profile_privacy: what a player lets other people see (5.14 "clear settings to hide data")
-- ---------------------------------------------------------------------------
create table if not exists public.profile_privacy (
  user_id uuid primary key references auth.users (id) on delete cascade,
  visibility text not null default 'public' check (visibility in ('public', 'friends', 'private')),
  show_ratings boolean not null default true,
  show_games boolean not null default true,
  allow_challenges text not null default 'friends' check (allow_challenges in ('anyone', 'friends', 'nobody')),
  updated_at timestamptz not null default now()
);

alter table public.profile_privacy enable row level security;

-- The settings themselves are not personal data: a viewer has to read them to know what to show.
drop policy if exists profile_privacy_read on public.profile_privacy;
create policy profile_privacy_read on public.profile_privacy
  for select to authenticated using (true);

drop policy if exists profile_privacy_insert_own on public.profile_privacy;
create policy profile_privacy_insert_own on public.profile_privacy
  for insert to authenticated with check (user_id = auth.uid());

drop policy if exists profile_privacy_update_own on public.profile_privacy;
create policy profile_privacy_update_own on public.profile_privacy
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

drop trigger if exists profile_privacy_touch on public.profile_privacy;
create trigger profile_privacy_touch
  before update on public.profile_privacy
  for each row execute function public.touch_updated_at();

grant select, insert, update on public.profile_privacy to authenticated;

-- ---------------------------------------------------------------------------
-- friend_requests: one pending request per direction
-- ---------------------------------------------------------------------------
create table if not exists public.friend_requests (
  id uuid primary key default gen_random_uuid(),
  from_id uuid not null references auth.users (id) on delete cascade,
  to_id uuid not null references auth.users (id) on delete cascade,
  message text check (message is null or char_length(message) <= 200),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'canceled')),
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  constraint friend_requests_not_self check (from_id <> to_id)
);

create unique index if not exists friend_requests_pending_pair
  on public.friend_requests (from_id, to_id) where status = 'pending';
create index if not exists friend_requests_incoming_idx
  on public.friend_requests (to_id, created_at desc) where status = 'pending';
create index if not exists friend_requests_outgoing_idx
  on public.friend_requests (from_id, created_at desc) where status = 'pending';

alter table public.friend_requests enable row level security;

drop policy if exists friend_requests_visible_to_both on public.friend_requests;
create policy friend_requests_visible_to_both on public.friend_requests
  for select to authenticated using (from_id = auth.uid() or to_id = auth.uid());

drop policy if exists friend_requests_insert_by_sender on public.friend_requests;
create policy friend_requests_insert_by_sender on public.friend_requests
  for insert to authenticated with check (from_id = auth.uid() and status = 'pending');

-- One policy for both sides, so the check cannot be satisfied by the other side's branch:
-- the recipient may accept or decline, the sender may only cancel.
drop policy if exists friend_requests_answered on public.friend_requests;
create policy friend_requests_answered on public.friend_requests
  for update to authenticated
  using ((to_id = auth.uid() or from_id = auth.uid()) and status = 'pending')
  with check (
    (to_id = auth.uid() and status in ('accepted', 'declined'))
    or (from_id = auth.uid() and status = 'canceled')
  );

drop policy if exists friend_requests_removed_by_sender on public.friend_requests;
create policy friend_requests_removed_by_sender on public.friend_requests
  for delete to authenticated using (from_id = auth.uid());

grant select, insert, update, delete on public.friend_requests to authenticated;

-- ---------------------------------------------------------------------------
-- friendships: undirected, stored once with the smaller id first
-- ---------------------------------------------------------------------------
create table if not exists public.friendships (
  user_a uuid not null references auth.users (id) on delete cascade,
  user_b uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_a, user_b),
  constraint friendships_order check (user_a < user_b)
);

create index if not exists friendships_b_idx on public.friendships (user_b);

alter table public.friendships enable row level security;

drop policy if exists friendships_visible_to_pair on public.friendships;
create policy friendships_visible_to_pair on public.friendships
  for select to authenticated using (user_a = auth.uid() or user_b = auth.uid());

-- Unfriending is the player's own choice and deletes their own row.
drop policy if exists friendships_removed_by_pair on public.friendships;
create policy friendships_removed_by_pair on public.friendships
  for delete to authenticated using (user_a = auth.uid() or user_b = auth.uid());

-- No insert or update policy: rows come from the accept trigger below, running as the definer.
grant select, delete on public.friendships to authenticated;

-- ---------------------------------------------------------------------------
-- user_blocks
-- ---------------------------------------------------------------------------
create table if not exists public.user_blocks (
  blocker_id uuid not null references auth.users (id) on delete cascade,
  blocked_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  constraint user_blocks_not_self check (blocker_id <> blocked_id)
);

alter table public.user_blocks enable row level security;

drop policy if exists user_blocks_own on public.user_blocks;
create policy user_blocks_own on public.user_blocks
  for select to authenticated using (blocker_id = auth.uid());

drop policy if exists user_blocks_insert_own on public.user_blocks;
create policy user_blocks_insert_own on public.user_blocks
  for insert to authenticated with check (blocker_id = auth.uid());

drop policy if exists user_blocks_delete_own on public.user_blocks;
create policy user_blocks_delete_own on public.user_blocks
  for delete to authenticated using (blocker_id = auth.uid());

grant select, insert, delete on public.user_blocks to authenticated;

-- ---------------------------------------------------------------------------
-- friend challenges: the record a friend accepts; the live game itself belongs to online play
-- ---------------------------------------------------------------------------
create table if not exists public.game_challenges (
  id uuid primary key default gen_random_uuid(),
  challenger_id uuid not null references auth.users (id) on delete cascade,
  opponent_id uuid not null references auth.users (id) on delete cascade,
  time_category text not null default 'rapid' check (time_category in ('bullet', 'blitz', 'rapid', 'classical', 'custom')),
  initial_ms integer not null default 600000 check (initial_ms between 10000 and 10800000),
  increment_ms integer not null default 0 check (increment_ms between 0 and 60000),
  rated boolean not null default false,
  color_choice text not null default 'random' check (color_choice in ('white', 'black', 'random')),
  message text check (message is null or char_length(message) <= 200),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'canceled', 'expired')),
  -- filled by the online-play layer when it creates the game: accept_challenge() sets this
  game_id uuid references public.online_games (id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '30 minutes',
  responded_at timestamptz,
  constraint game_challenges_not_self check (challenger_id <> opponent_id)
);

-- Earlier runs of this file used online_game_id; keep one name so accept_challenge() can write it.
do $$
begin
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'game_challenges' and column_name = 'online_game_id')
     and not exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'game_challenges' and column_name = 'game_id') then
    alter table public.game_challenges rename column online_game_id to game_id;
  end if;
end $$;

create index if not exists game_challenges_incoming_idx
  on public.game_challenges (opponent_id, created_at desc) where status = 'pending';
create index if not exists game_challenges_outgoing_idx
  on public.game_challenges (challenger_id, created_at desc) where status = 'pending';

alter table public.game_challenges enable row level security;

drop policy if exists game_challenges_visible_to_both on public.game_challenges;
create policy game_challenges_visible_to_both on public.game_challenges
  for select to authenticated using (challenger_id = auth.uid() or opponent_id = auth.uid());

drop policy if exists game_challenges_insert_by_challenger on public.game_challenges;
create policy game_challenges_insert_by_challenger on public.game_challenges
  for insert to authenticated with check (challenger_id = auth.uid() and status = 'pending');

drop policy if exists game_challenges_answered on public.game_challenges;
create policy game_challenges_answered on public.game_challenges
  for update to authenticated
  using ((opponent_id = auth.uid() or challenger_id = auth.uid()) and status = 'pending')
  with check (
    (opponent_id = auth.uid() and status in ('accepted', 'declined'))
    or (challenger_id = auth.uid() and status = 'canceled')
  );

grant select, insert, update on public.game_challenges to authenticated;

-- ---------------------------------------------------------------------------
-- helpers: friendship and block checks that ignore row level security on purpose
-- ---------------------------------------------------------------------------
create or replace function public.are_friends(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.friendships f
    where f.user_a = least(a, b) and f.user_b = greatest(a, b)
  );
$$;

create or replace function public.is_blocked(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.user_blocks bl
    where (bl.blocker_id = a and bl.blocked_id = b) or (bl.blocker_id = b and bl.blocked_id = a)
  );
$$;

revoke all on function public.are_friends(uuid, uuid) from public;
revoke all on function public.is_blocked(uuid, uuid) from public;
grant execute on function public.are_friends(uuid, uuid) to authenticated;
grant execute on function public.is_blocked(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- friend request rules: no self, no block, no duplicate, no flood
-- ---------------------------------------------------------------------------
create or replace function public.friend_requests_validate()
returns trigger language plpgsql security definer set search_path = public as $$
declare pending_out integer;
begin
  if new.from_id <> auth.uid() then
    raise exception 'not your request' using errcode = '42501';
  end if;
  if public.is_suspended(new.from_id) then
    raise exception 'account suspended' using errcode = '42501';
  end if;
  if public.is_blocked(new.from_id, new.to_id) then
    raise exception 'blocked' using errcode = '42501';
  end if;
  if public.are_friends(new.from_id, new.to_id) then
    raise exception 'already friends' using errcode = '23505';
  end if;
  if exists (
    select 1 from public.friend_requests r
    where r.from_id = new.to_id and r.to_id = new.from_id and r.status = 'pending'
  ) then
    raise exception 'this player already asked you' using errcode = '23505';
  end if;
  select count(*) into pending_out
    from public.friend_requests where from_id = new.from_id and status = 'pending';
  if pending_out >= 20 then
    raise exception 'too many pending requests' using errcode = '54000';
  end if;
  if (select count(*) from public.friend_requests
      where from_id = new.from_id and created_at > now() - interval '1 day') >= 100 then
    raise exception 'daily request limit reached' using errcode = '54000';
  end if;
  return new;
end $$;

drop trigger if exists friend_requests_validate_before on public.friend_requests;
create trigger friend_requests_validate_before
  before insert on public.friend_requests
  for each row execute function public.friend_requests_validate();

create or replace function public.friend_requests_notify()
returns trigger language plpgsql security definer set search_path = public as $$
declare sender_name text;
begin
  select coalesce(display_name, 'لاعب') into sender_name from public.profiles where id = new.from_id;
  perform public.emit_notification(
    new.to_id, 'friend_request',
    jsonb_build_object('name', sender_name),
    '/friends', 'friendreq:' || new.id::text
  );
  return new;
end $$;

drop trigger if exists friend_requests_notify_after on public.friend_requests;
create trigger friend_requests_notify_after
  after insert on public.friend_requests
  for each row execute function public.friend_requests_notify();

-- Accepting creates the friendship here, so no browser session can create one directly.
create or replace function public.friend_requests_settle()
returns trigger language plpgsql security definer set search_path = public as $$
declare accepter_name text;
begin
  if new.status = 'accepted' and old.status = 'pending' then
    insert into public.friendships (user_a, user_b)
    values (least(new.from_id, new.to_id), greatest(new.from_id, new.to_id))
    on conflict do nothing;
    new.responded_at := now();
    delete from public.friend_requests r
      where r.status = 'pending'
        and r.id <> new.id
        and ((r.from_id = new.from_id and r.to_id = new.to_id) or (r.from_id = new.to_id and r.to_id = new.from_id));
    select coalesce(display_name, 'لاعب') into accepter_name from public.profiles where id = new.to_id;
    perform public.emit_notification(
      new.from_id, 'friend_accepted',
      jsonb_build_object('name', accepter_name),
      '/friends', 'friendok:' || new.id::text
    );
  elsif new.status in ('declined', 'canceled') and old.status = 'pending' then
    new.responded_at := now();
  end if;
  return new;
end $$;

drop trigger if exists friend_requests_settle_before on public.friend_requests;
create trigger friend_requests_settle_before
  before update on public.friend_requests
  for each row execute function public.friend_requests_settle();

-- A block is final for the pair: it clears the friendship and every waiting request.
create or replace function public.user_blocks_apply()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  delete from public.friendships
    where user_a = least(new.blocker_id, new.blocked_id)
      and user_b = greatest(new.blocker_id, new.blocked_id);
  delete from public.friend_requests r
    where r.status = 'pending'
      and ((r.from_id = new.blocker_id and r.to_id = new.blocked_id)
        or (r.from_id = new.blocked_id and r.to_id = new.blocker_id));
  update public.game_challenges c
    set status = 'canceled', responded_at = now()
    where c.status = 'pending'
      and ((c.challenger_id = new.blocker_id and c.opponent_id = new.blocked_id)
        or (c.challenger_id = new.blocked_id and c.opponent_id = new.blocker_id));
  return new;
end $$;

drop trigger if exists user_blocks_apply_after on public.user_blocks;
create trigger user_blocks_apply_after
  after insert on public.user_blocks
  for each row execute function public.user_blocks_apply();

-- ---------------------------------------------------------------------------
-- challenge rules: friends only unless the opponent allows anyone, never across a block
-- ---------------------------------------------------------------------------
create or replace function public.game_challenges_validate()
returns trigger language plpgsql security definer set search_path = public as $$
declare allowed text;
begin
  if new.challenger_id <> auth.uid() then
    raise exception 'not your challenge' using errcode = '42501';
  end if;
  if public.is_suspended(new.challenger_id) then
    raise exception 'account suspended' using errcode = '42501';
  end if;
  if public.is_blocked(new.challenger_id, new.opponent_id) then
    raise exception 'blocked' using errcode = '42501';
  end if;
  select coalesce((select allow_challenges from public.profile_privacy where user_id = new.opponent_id), 'friends')
    into allowed;
  if allowed = 'nobody' then
    raise exception 'this player does not take challenges' using errcode = '42501';
  end if;
  if allowed = 'friends' and not public.are_friends(new.challenger_id, new.opponent_id) then
    raise exception 'friends only' using errcode = '42501';
  end if;
  if (select count(*) from public.game_challenges
      where challenger_id = new.challenger_id and created_at > now() - interval '1 hour') >= 20 then
    raise exception 'too many challenges' using errcode = '54000';
  end if;
  return new;
end $$;

drop trigger if exists game_challenges_validate_before on public.game_challenges;
create trigger game_challenges_validate_before
  before insert on public.game_challenges
  for each row execute function public.game_challenges_validate();

create or replace function public.game_challenges_notify()
returns trigger language plpgsql security definer set search_path = public as $$
declare sender_name text;
begin
  select coalesce(display_name, 'لاعب') into sender_name from public.profiles where id = new.challenger_id;
  perform public.emit_notification(
    new.opponent_id, 'challenge',
    jsonb_build_object('name', sender_name, 'category', new.time_category, 'rated', new.rated),
    '/friends', 'challenge:' || new.id::text
  );
  return new;
end $$;

drop trigger if exists game_challenges_notify_after on public.game_challenges;
create trigger game_challenges_notify_after
  after insert on public.game_challenges
  for each row execute function public.game_challenges_notify();

-- The online-play layer creates the game and calls this to link it back to the challenge.
create or replace function public.attach_challenge_game(p_challenge uuid, p_game uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare c public.game_challenges; g public.online_games;
begin
  select * into c from public.game_challenges where id = p_challenge for update;
  if c.id is null then raise exception 'challenge not found' using errcode = '22023'; end if;
  if auth.uid() is null or auth.uid() not in (c.challenger_id, c.opponent_id) then
    raise exception 'not your challenge' using errcode = '42501';
  end if;
  if c.status <> 'accepted' then
    raise exception 'challenge is not accepted yet' using errcode = '22023';
  end if;
  select * into g from public.online_games where id = p_game;
  if g.id is null then raise exception 'game not found' using errcode = '22023'; end if;
  if auth.uid() not in (g.white_id, g.black_id) then
    raise exception 'you are not in that game' using errcode = '42501';
  end if;
  if c.game_id is not null and c.game_id <> p_game then
    raise exception 'challenge already has a game' using errcode = '23505';
  end if;
  update public.game_challenges set game_id = p_game where id = p_challenge;
  return p_game;
end $$;

revoke all on function public.attach_challenge_game(uuid, uuid) from public;
grant execute on function public.attach_challenge_game(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- public_profiles: the columns another player may see, for active accounts only
-- ---------------------------------------------------------------------------
create or replace view public.public_profiles as
select
  p.id,
  p.display_name,
  p.locale,
  p.created_at,
  coalesce(pr.visibility, 'public') as visibility,
  coalesce(pr.show_ratings, true) as show_ratings,
  coalesce(pr.show_games, true) as show_games,
  coalesce(pr.allow_challenges, 'friends') as allow_challenges,
  (select count(*) from public.friendships f where f.user_a = p.id or f.user_b = p.id) as friend_count
from public.profiles p
left join public.profile_privacy pr on pr.user_id = p.id
where coalesce(p.status, 'active') = 'active';

grant select on public.public_profiles to anon, authenticated;

-- ---------------------------------------------------------------------------
-- leaderboards (5.7): overall rating, and the weekly/monthly movers
-- ---------------------------------------------------------------------------
create or replace view public.leaderboard as
select
  r.user_id,
  p.display_name,
  r.category,
  r.rating,
  r.games,
  r.updated_at
from public.user_ratings r
join public.profiles p on p.id = r.user_id
where coalesce(p.status, 'active') = 'active'
  and coalesce((select pp.visibility from public.profile_privacy pp where pp.user_id = r.user_id), 'public') <> 'private'
  and coalesce((select pp.show_ratings from public.profile_privacy pp where pp.user_id = r.user_id), true);

grant select on public.leaderboard to anon, authenticated;

create or replace view public.rating_progress_weekly as
select
  h.user_id,
  p.display_name,
  h.category,
  sum(h.rating_after - h.rating_before) as delta,
  count(*) as games,
  max(h.created_at) as last_game_at
from public.rating_history h
join public.profiles p on p.id = h.user_id
where h.created_at > now() - interval '7 days'
  and coalesce(p.status, 'active') = 'active'
  and coalesce((select pp.visibility from public.profile_privacy pp where pp.user_id = h.user_id), 'public') <> 'private'
  and coalesce((select pp.show_ratings from public.profile_privacy pp where pp.user_id = h.user_id), true)
group by h.user_id, p.display_name, h.category;

create or replace view public.rating_progress_monthly as
select
  h.user_id,
  p.display_name,
  h.category,
  sum(h.rating_after - h.rating_before) as delta,
  count(*) as games,
  max(h.created_at) as last_game_at
from public.rating_history h
join public.profiles p on p.id = h.user_id
where h.created_at > now() - interval '30 days'
  and coalesce(p.status, 'active') = 'active'
  and coalesce((select pp.visibility from public.profile_privacy pp where pp.user_id = h.user_id), 'public') <> 'private'
  and coalesce((select pp.show_ratings from public.profile_privacy pp where pp.user_id = h.user_id), true)
group by h.user_id, p.display_name, h.category;

grant select on public.rating_progress_weekly to anon, authenticated;
grant select on public.rating_progress_monthly to anon, authenticated;
