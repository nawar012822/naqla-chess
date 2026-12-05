-- NAQLA Chess: accounts, saved games and coach reviews.
--
-- Run this once in the Supabase SQL editor of the project (Dashboard -> SQL Editor -> New query -> paste -> Run).
-- It is written to be safe to run on an empty project. It creates tables, indexes, row level security
-- policies and one trigger, and it grants nothing to the anon role except what the policies allow.
--
-- Rules this schema follows:
--   * every row belongs to exactly one auth user, and row level security makes that the only visible scope;
--   * the browser only ever holds the publishable (anon) key, never the service role key;
--   * deleting an account deletes its games and reviews (on delete cascade).

-- ---------------------------------------------------------------------------
-- profiles: one row per auth user, created automatically on sign-up
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  locale text not null default 'ar-EG' check (locale in ('ar-EG', 'en')),
  chesscom_username text,
  piece_set text not null default 'classic' check (piece_set in ('classic', 'outline', 'solid')),
  board_style text not null default '2d' check (board_style in ('2d', '3d')),
  academy_progress jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

drop policy if exists "profiles are visible to their owner" on public.profiles;
create policy "profiles are visible to their owner"
  on public.profiles for select
  using (auth.uid() = id);

drop policy if exists "profiles are editable by their owner" on public.profiles;
create policy "profiles are editable by their owner"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- Inserts come from the trigger below, not from the browser.
drop policy if exists "profiles are inserted for their owner" on public.profiles;
create policy "profiles are inserted for their owner"
  on public.profiles for insert
  with check (auth.uid() = id);

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists profiles_touch_updated_at on public.profiles;
create trigger profiles_touch_updated_at
  before update on public.profiles
  for each row execute function public.touch_updated_at();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'display_name', split_part(coalesce(new.email, ''), '@', 1)))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- games: a saved PGN, from a game played here, an imported Chess.com game, or a pasted PGN
-- ---------------------------------------------------------------------------
create table if not exists public.games (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  source text not null check (source in ('local', 'chesscom', 'pgn')),
  external_id text,
  pgn text not null,
  white_name text,
  black_name text,
  result text check (result is null or result in ('1-0', '0-1', '1/2-1/2', '*')),
  time_class text,
  played_at timestamptz,
  created_at timestamptz not null default now(),
  constraint games_external_id_is_per_owner unique (owner_id, source, external_id)
);

create index if not exists games_owner_played_at_idx on public.games (owner_id, played_at desc nulls last);

alter table public.games enable row level security;

drop policy if exists "games are visible to their owner" on public.games;
create policy "games are visible to their owner"
  on public.games for select
  using (auth.uid() = owner_id);

drop policy if exists "games are inserted by their owner" on public.games;
create policy "games are inserted by their owner"
  on public.games for insert
  with check (auth.uid() = owner_id);

drop policy if exists "games are updated by their owner" on public.games;
create policy "games are updated by their owner"
  on public.games for update
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

drop policy if exists "games are deleted by their owner" on public.games;
create policy "games are deleted by their owner"
  on public.games for delete
  using (auth.uid() = owner_id);

-- ---------------------------------------------------------------------------
-- reviews: one coach review of one saved game
-- ---------------------------------------------------------------------------
create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.games (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  plies integer not null check (plies >= 0),
  blunders integer not null default 0 check (blunders >= 0),
  mistakes integer not null default 0 check (mistakes >= 0),
  inaccuracies integer not null default 0 check (inaccuracies >= 0),
  truncated boolean not null default false,
  created_at timestamptz not null default now()
);

-- one review per game: reviewing the same game again replaces the old review instead of adding one
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'reviews_one_per_game') then
    delete from public.reviews old
    using public.reviews newer
    where old.game_id = newer.game_id and old.created_at < newer.created_at;
    alter table public.reviews add constraint reviews_one_per_game unique (game_id);
  end if;
end;
$$;

create index if not exists reviews_owner_created_at_idx on public.reviews (owner_id, created_at desc);

alter table public.reviews enable row level security;

drop policy if exists "reviews are visible to their owner" on public.reviews;
create policy "reviews are visible to their owner"
  on public.reviews for select
  using (auth.uid() = owner_id);

drop policy if exists "reviews are inserted by their owner" on public.reviews;
create policy "reviews are inserted by their owner"
  on public.reviews for insert
  with check (auth.uid() = owner_id and exists (
    select 1 from public.games g where g.id = game_id and g.owner_id = auth.uid()
  ));

drop policy if exists "reviews are updated by their owner" on public.reviews;
create policy "reviews are updated by their owner"
  on public.reviews for update
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

drop policy if exists "reviews are deleted by their owner" on public.reviews;
create policy "reviews are deleted by their owner"
  on public.reviews for delete
  using (auth.uid() = owner_id);

-- ---------------------------------------------------------------------------
-- review_moves: the flagged moves of a review
-- ---------------------------------------------------------------------------
create table if not exists public.review_moves (
  id bigint generated always as identity primary key,
  review_id uuid not null references public.reviews (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  ply integer not null check (ply > 0),
  move_number integer not null check (move_number > 0),
  colour text not null check (colour in ('w', 'b')),
  san text not null,
  best_uci text,
  loss_cp integer not null check (loss_cp >= 0),
  category text not null check (category in ('good', 'inaccuracy', 'mistake', 'blunder'))
);

create index if not exists review_moves_review_idx on public.review_moves (review_id, ply);

alter table public.review_moves enable row level security;

drop policy if exists "review moves are visible to their owner" on public.review_moves;
create policy "review moves are visible to their owner"
  on public.review_moves for select
  using (auth.uid() = owner_id);

drop policy if exists "review moves are inserted by their owner" on public.review_moves;
create policy "review moves are inserted by their owner"
  on public.review_moves for insert
  with check (auth.uid() = owner_id and exists (
    select 1 from public.reviews r where r.id = review_id and r.owner_id = auth.uid()
  ));

drop policy if exists "review moves are deleted by their owner" on public.review_moves;
create policy "review moves are deleted by their owner"
  on public.review_moves for delete
  using (auth.uid() = owner_id);

-- ---------------------------------------------------------------------------
-- sanity checks you can run after the script
-- ---------------------------------------------------------------------------
-- select tablename, rowsecurity from pg_tables where schemaname = 'public' order by tablename;
-- select tablename, policyname, cmd from pg_policies where schemaname = 'public' order by tablename, policyname;

-- ---------------------------------------------------------------------------
-- table privileges
-- Row level security decides which rows; these grants decide whether the role may touch the table
-- at all. Signed-out visitors get read only, and the policies return them nothing.
-- ---------------------------------------------------------------------------
grant usage on schema public to anon, authenticated;

grant select, insert, update, delete on public.profiles to authenticated;
grant select, insert, update, delete on public.games to authenticated;
grant select, insert, update, delete on public.reviews to authenticated;
grant select, insert, update, delete on public.review_moves to authenticated;

grant select on public.profiles, public.games, public.reviews, public.review_moves to anon;

-- Owner role. Membership is a row in app_admins; nothing in the browser can grant it.
create table if not exists public.app_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  note text,
  created_at timestamptz not null default now()
);
alter table public.app_admins enable row level security;
drop policy if exists app_admins_self_read on public.app_admins;
create policy app_admins_self_read on public.app_admins for select to authenticated using (user_id = auth.uid());
grant select on public.app_admins to authenticated;
revoke all on public.app_admins from anon;

-- Owner-only numbers. Returns null for anyone who is not in app_admins.
create or replace function public.admin_stats()
returns jsonb language plpgsql security definer set search_path = public as $$
declare result jsonb;
begin
  if not exists (select 1 from public.app_admins where user_id = auth.uid()) then
    return null;
  end if;
  select jsonb_build_object(
    'profiles', (select count(*) from public.profiles),
    'games', (select count(*) from public.games),
    'reviews', (select count(*) from public.reviews),
    'admins', (select count(*) from public.app_admins),
    'you', auth.uid()
  ) into result;
  return result;
end;
$$;
revoke all on function public.admin_stats() from public;
grant execute on function public.admin_stats() to authenticated;
