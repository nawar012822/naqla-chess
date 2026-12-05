-- Online play (5.6) and rating (5.7): tables the server writes and the browser only reads.
-- Applied additively: no existing table is altered or dropped.
-- The browser never writes a move, a clock, a result or a rating. Writes happen through the
-- move API with the service role after the server validates the move, so a player cannot
-- change a result or a rating from the client (spec 7.2, 7.3).

create table if not exists public.online_games (
  id uuid primary key default gen_random_uuid(),
  white_id uuid references auth.users(id) on delete set null,
  black_id uuid references auth.users(id) on delete set null,
  status text not null default 'waiting' check (status in ('waiting', 'active', 'finished', 'aborted')),
  result text check (result in ('white', 'black', 'draw')),
  result_reason text check (result_reason in ('checkmate', 'resignation', 'timeout', 'draw_agreed', 'stalemate', 'insufficient_material', 'threefold', 'fifty_move', 'abandoned')),
  rated boolean not null default false,
  time_category text not null check (time_category in ('bullet', 'blitz', 'rapid', 'classical')),
  initial_ms integer not null check (initial_ms between 10000 and 10800000),
  increment_ms integer not null default 0 check (increment_ms between 0 and 60000),
  white_ms integer not null,
  black_ms integer not null,
  turn text not null default 'w' check (turn in ('w', 'b')),
  fen text not null,
  ply integer not null default 0 check (ply >= 0),
  last_move_at timestamptz,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  ended_at timestamptz,
  invite_code text unique
);

create index if not exists online_games_white_idx on public.online_games (white_id, created_at desc);
create index if not exists online_games_black_idx on public.online_games (black_id, created_at desc);
create index if not exists online_games_open_idx on public.online_games (status) where status in ('waiting', 'active');

create table if not exists public.online_moves (
  game_id uuid not null references public.online_games(id) on delete cascade,
  ply integer not null check (ply > 0),
  color text not null check (color in ('w', 'b')),
  san text not null,
  uci text not null,
  fen_after text not null,
  clock_ms integer not null check (clock_ms >= 0),
  played_at timestamptz not null default now(),
  primary key (game_id, ply)
);

create table if not exists public.matchmaking_queue (
  user_id uuid primary key references auth.users(id) on delete cascade,
  time_category text not null check (time_category in ('bullet', 'blitz', 'rapid', 'classical')),
  initial_ms integer not null,
  increment_ms integer not null default 0,
  rated boolean not null default true,
  rating integer not null default 1200,
  joined_at timestamptz not null default now(),
  game_id uuid references public.online_games(id) on delete set null
);

create table if not exists public.game_invites (
  code text primary key,
  host_id uuid not null references auth.users(id) on delete cascade,
  guest_id uuid references auth.users(id) on delete set null,
  time_category text not null check (time_category in ('bullet', 'blitz', 'rapid', 'classical')),
  initial_ms integer not null,
  increment_ms integer not null default 0,
  rated boolean not null default false,
  status text not null default 'open' check (status in ('open', 'accepted', 'declined', 'expired', 'cancelled')),
  game_id uuid references public.online_games(id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '30 minutes'
);

create table if not exists public.user_ratings (
  user_id uuid not null references auth.users(id) on delete cascade,
  category text not null check (category in ('bullet', 'blitz', 'rapid', 'classical')),
  rating numeric(7, 2) not null default 1200,
  deviation numeric(7, 2) not null default 350,
  volatility numeric(7, 4) not null default 0.06,
  games integer not null default 0,
  updated_at timestamptz not null default now(),
  primary key (user_id, category)
);

create table if not exists public.rating_history (
  id bigserial primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  category text not null,
  game_id uuid references public.online_games(id) on delete set null,
  rating_before numeric(7, 2) not null,
  rating_after numeric(7, 2) not null,
  deviation_before numeric(7, 2) not null,
  deviation_after numeric(7, 2) not null,
  result text not null check (result in ('win', 'loss', 'draw')),
  created_at timestamptz not null default now()
);

create index if not exists rating_history_user_idx on public.rating_history (user_id, created_at desc);

alter table public.online_games enable row level security;
alter table public.online_moves enable row level security;
alter table public.matchmaking_queue enable row level security;
alter table public.game_invites enable row level security;
alter table public.user_ratings enable row level security;
alter table public.rating_history enable row level security;

-- A game is visible to its two players only; spectating is not part of 5.6.
drop policy if exists online_games_read on public.online_games;
create policy online_games_read on public.online_games
  for select using (auth.uid() = white_id or auth.uid() = black_id);

drop policy if exists online_moves_read on public.online_moves;
create policy online_moves_read on public.online_moves
  for select using (exists (
    select 1 from public.online_games g
    where g.id = online_moves.game_id and (auth.uid() = g.white_id or auth.uid() = g.black_id)
  ));

-- The queue is the one place a player writes directly: joining and leaving it is their own row.
drop policy if exists matchmaking_queue_own on public.matchmaking_queue;
create policy matchmaking_queue_own on public.matchmaking_queue
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists game_invites_read on public.game_invites;
create policy game_invites_read on public.game_invites
  for select using (auth.uid() = host_id or auth.uid() = guest_id or status = 'open');

drop policy if exists game_invites_insert on public.game_invites;
create policy game_invites_insert on public.game_invites
  for insert with check (auth.uid() = host_id);

drop policy if exists user_ratings_read on public.user_ratings;
create policy user_ratings_read on public.user_ratings
  for select using (true);

drop policy if exists rating_history_read on public.rating_history;
create policy rating_history_read on public.rating_history
  for select using (auth.uid() = user_id);

-- No insert, update or delete policy exists for online_games, online_moves, user_ratings or
-- rating_history on purpose: the service role (server) is the only writer.

-- Grants: reading is allowed where a policy allows it; writing only where a player owns the row.
-- online_games, online_moves, user_ratings and rating_history get SELECT only, so no browser
-- session can insert, update or delete a game, a move, a result or a rating even if a policy
-- were ever loosened by mistake.
grant select on public.online_games to authenticated;
grant select on public.online_moves to authenticated;
grant select on public.user_ratings to authenticated;
grant select on public.rating_history to authenticated;
grant select, insert, update, delete on public.matchmaking_queue to authenticated;
grant select, insert, update on public.game_invites to authenticated;
