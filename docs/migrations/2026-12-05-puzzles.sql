-- NAQLA Chess: puzzles, attempts, progress and the daily challenge.
--
-- Additive only. It creates new tables and functions and changes nothing that already exists,
-- so it is safe while the older frontend is still the deployed one.
--
-- Rules kept here:
--   * the puzzle catalogue lives in the database so the difficulty rating of a position is not
--     something the browser can choose;
--   * the browser never writes a rating: record_puzzle_attempt() is security definer, reads the
--     catalogue rating itself and returns the new number;
--   * every user row is owner-only through row level security, and no policy lets a client insert
--     an attempt or a rating directly;
--   * the catalogue has no policies at all: it is read only inside the function.

-- ---------------------------------------------------------------------------
-- puzzles: the catalogue, generated from src/content/puzzles.ts by scripts/puzzle-seed.mjs
-- ---------------------------------------------------------------------------
create table if not exists public.puzzles (
  id text primary key,
  theme text not null check (theme in ('tactic', 'mate', 'attack', 'defense', 'endgame')),
  level smallint not null check (level between 1 and 5),
  rating integer not null check (rating between 400 and 2400),
  fen text not null,
  line jsonb not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.puzzles enable row level security;

insert into public.puzzles (id, theme, level, rating, fen, line, active) values
  ('p-tac-hang-01', 'tactic', 1, 700, 'r3k3/8/2n5/1B6/8/8/8/4K3 w - - 0 1', '["b5c6"]'::jsonb, true),
  ('p-tac-hang-02', 'tactic', 1, 750, '4k3/8/8/8/3q4/4P3/8/4K3 w - - 0 1', '["e3d4"]'::jsonb, true),
  ('p-fork-r-02', 'tactic', 1, 800, '8/2r1k3/8/8/8/2N5/8/6K1 w - - 0 1', '["c3d5","e7e8","d5c7"]'::jsonb, true),
  ('p-fork-q-01', 'tactic', 1, 800, '2q1k3/6pp/8/5N2/8/8/8/4K3 w - - 0 1', '["f5d6","e8d8","d6c8"]'::jsonb, true),
  ('p-defense-03', 'defense', 1, 750, '4r1k1/8/8/8/8/8/5PPP/6K1 w - - 0 1', '["h2h3"]'::jsonb, true),
  ('p-mate-backrank-01', 'mate', 1, 700, '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', '["a1a8"]'::jsonb, true),
  ('p-mate-queen-01', 'mate', 1, 750, '7k/7p/5KQ1/8/8/8/8/8 w - - 0 1', '["g6g7"]'::jsonb, true),
  ('p-endgame-key-01', 'endgame', 1, 800, '6k1/8/5K2/4P3/8/8/8/8 w - - 0 1', '["e5e6","g8f8","e6e7","f8g8","e7e8q"]'::jsonb, true),
  ('p-fork-r-01', 'tactic', 2, 1000, '4k3/8/8/1q3N2/8/8/8/4K3 w - - 0 1', '["f5d6","e8d8","d6b5"]'::jsonb, true),
  ('p-pin-01', 'tactic', 2, 1000, '3qk3/8/5n2/4P1B1/8/8/8/6K1 w - - 0 1', '["e5f6"]'::jsonb, true),
  ('p-skewer-01', 'tactic', 2, 1050, '8/6q1/5k2/8/8/B7/8/7K w - - 0 1', '["a3b2","f6g6","b2g7"]'::jsonb, true),
  ('p-fork-n-01', 'tactic', 2, 1000, '2q3k1/5p1p/6N1/8/8/8/8/6K1 w - - 0 1', '["g6e7","g8f8","e7c8"]'::jsonb, true),
  ('p-fork-p-01', 'tactic', 2, 950, '6k1/pp6/3n1n2/8/4P3/8/8/6K1 w - - 0 1', '["e4e5","d6b5","e5f6"]'::jsonb, true),
  ('p-mate-qd8-01', 'mate', 2, 900, '6k1/5ppp/8/8/8/8/8/3Q2K1 w - - 0 1', '["d1d8"]'::jsonb, true),
  ('p-mate-rook-kh8', 'mate', 2, 900, '7k/6pp/8/8/8/8/8/R5K1 w - - 0 1', '["a1a8"]'::jsonb, true),
  ('p-mate-bishop-01', 'mate', 2, 950, '7k/6pp/6Q1/8/8/8/8/B5K1 w - - 0 1', '["g6g7"]'::jsonb, true),
  ('p-defense-01', 'defense', 2, 1100, '4r1k1/5ppp/8/8/8/2N5/5PPP/6K1 w - - 0 1', '["h2h3"]'::jsonb, true),
  ('p-endgame-promote-01', 'endgame', 2, 950, '3k4/8/3KP3/8/8/8/8/8 w - - 0 1', '["e6e7","d8c8","e7e8q"]'::jsonb, true),
  ('p-pin-q-01', 'tactic', 3, 1300, '4k3/4q3/2n5/3N4/8/8/8/4R1K1 w - - 0 1', '["d5e7","c6e7"]'::jsonb, true),
  ('p-mate-smother-01', 'mate', 3, 1200, '6rk/6pp/8/4N3/8/8/8/4K3 w - - 0 1', '["e5f7"]'::jsonb, true),
  ('p-mate-sac-01', 'mate', 3, 1300, '6k1/5ppp/8/3b4/4Q3/8/8/R5K1 w - - 0 1', '["a1a8","d5a8","e4a8"]'::jsonb, true),
  ('p-attack-disc-01', 'attack', 3, 1250, '3q1k2/8/8/8/3N4/8/8/3R2K1 w - - 0 1', '["d4e6","f8e7","d1d8"]'::jsonb, true),
  ('p-attack-sac-01', 'attack', 3, 1250, '3qk3/5ppp/8/8/2B5/8/8/3Q2K1 w - - 0 1', '["c4f7","e8f7","d1d8"]'::jsonb, true),
  ('p-defense-02', 'defense', 3, 1250, '6k1/8/2bR4/8/8/7q/5PPP/6K1 w - - 0 1', '["d6c6"]'::jsonb, true),
  ('p-endgame-race-01', 'endgame', 3, 1150, '6k1/8/8/P6p/8/8/8/6K1 w - - 0 1', '["a5a6","h5h4","a6a7","h4h3","a7a8q"]'::jsonb, true),
  ('p-mate-smother-sac', 'mate', 4, 1400, '5r1k/6pp/7N/8/8/1Q6/8/6K1 w - - 0 1', '["b3g8","f8g8","h6f7"]'::jsonb, true),
  ('p-endgame-break-01', 'endgame', 4, 1500, '7k/pp6/8/PPP5/8/8/8/7K w - - 0 1', '["b5b6","a7b6","c5c6","b7c6","a5a6","h8h7","a6a7"]'::jsonb, true),
  ('p-endgame-race-02', 'endgame', 5, 1620, '8/7k/P7/8/8/7p/8/5K2 w - - 0 1', '["a6a7","h3h2","a7a8q","h2h1q","a8h1"]'::jsonb, true)
on conflict (id) do update set
  theme = excluded.theme,
  level = excluded.level,
  rating = excluded.rating,
  fen = excluded.fen,
  line = excluded.line,
  active = excluded.active;

-- ---------------------------------------------------------------------------
-- puzzle_attempts: one row per try, the record the rating is computed from
-- ---------------------------------------------------------------------------
create table if not exists public.puzzle_attempts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  puzzle_id text not null references public.puzzles (id) on delete cascade,
  solved boolean not null,
  hints_used smallint not null default 0 check (hints_used between 0 and 2),
  rating_before integer not null,
  rating_after integer not null,
  created_at timestamptz not null default now()
);

create index if not exists puzzle_attempts_owner_created_idx
  on public.puzzle_attempts (owner_id, created_at desc);

alter table public.puzzle_attempts enable row level security;

drop policy if exists "puzzle attempts are visible to their owner" on public.puzzle_attempts;
create policy "puzzle attempts are visible to their owner"
  on public.puzzle_attempts for select
  using (auth.uid() = owner_id);

-- No insert, update or delete policy: attempts are written only by record_puzzle_attempt().

-- ---------------------------------------------------------------------------
-- puzzle_progress: one row per player, the current rating and the totals
-- ---------------------------------------------------------------------------
create table if not exists public.puzzle_progress (
  owner_id uuid primary key references auth.users (id) on delete cascade,
  rating integer not null default 800 check (rating between 400 and 2400),
  attempts integer not null default 0 check (attempts >= 0),
  solved integer not null default 0 check (solved >= 0),
  hints_used integer not null default 0 check (hints_used >= 0),
  daily_days date[] not null default '{}',
  updated_at timestamptz not null default now()
);

alter table public.puzzle_progress enable row level security;

drop policy if exists "puzzle progress is visible to its owner" on public.puzzle_progress;
create policy "puzzle progress is visible to its owner"
  on public.puzzle_progress for select
  using (auth.uid() = owner_id);

-- ---------------------------------------------------------------------------
-- daily_challenges: which puzzle was the puzzle of the day
-- ---------------------------------------------------------------------------
create table if not exists public.daily_challenges (
  day date primary key,
  puzzle_id text not null references public.puzzles (id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.daily_challenges enable row level security;
-- No policies: written and read only inside record_puzzle_attempt().

-- ---------------------------------------------------------------------------
-- record_puzzle_attempt: the one place a puzzle result and a rating meet
-- ---------------------------------------------------------------------------
create or replace function public.record_puzzle_attempt(
  p_puzzle_id text,
  p_solved boolean,
  p_hints smallint default 0,
  p_day date default null
)
returns table (rating integer, delta integer, attempts integer, solved integer, daily_days date[])
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner uuid := auth.uid();
  v_puzzle_rating integer;
  v_rating integer;
  v_attempts integer;
  v_hints smallint := greatest(coalesce(p_hints, 0), 0);
  v_score numeric;
  v_expected numeric;
  v_k numeric;
  v_delta integer;
  v_new integer;
  v_day_puzzle text;
  v_days date[];
begin
  if v_owner is null then
    raise exception 'not-signed-in' using errcode = '28000';
  end if;

  select p.rating into v_puzzle_rating
    from public.puzzles p
   where p.id = p_puzzle_id and p.active;
  if v_puzzle_rating is null then
    raise exception 'unknown-puzzle' using errcode = '22023';
  end if;

  insert into public.puzzle_progress (owner_id) values (v_owner)
  on conflict (owner_id) do nothing;

  select p.rating, p.attempts, p.daily_days
    into v_rating, v_attempts, v_days
    from public.puzzle_progress p
   where p.owner_id = v_owner
     for update;

  -- A clean solve is a win, a solve that needed a hint is a draw, a failed try is a loss.
  v_score := case when not coalesce(p_solved, false) then 0 when v_hints > 0 then 0.5 else 1 end;
  v_k := case when v_attempts < 10 then 40 when v_attempts < 30 then 24 else 16 end;
  v_expected := 1.0 / (1.0 + power(10.0, (v_puzzle_rating - v_rating) / 400.0));
  v_delta := round(v_k * (v_score - v_expected));
  v_new := least(2400, greatest(400, v_rating + v_delta));
  v_delta := v_new - v_rating;

  if p_day is not null then
    insert into public.daily_challenges (day, puzzle_id) values (p_day, p_puzzle_id)
    on conflict (day) do nothing;
    select d.puzzle_id into v_day_puzzle from public.daily_challenges d where d.day = p_day;
    if v_day_puzzle = p_puzzle_id and coalesce(p_solved, false) and not (p_day = any (v_days)) then
      v_days := array_append(v_days, p_day);
    end if;
  end if;

  update public.puzzle_progress p
     set rating = v_new,
         attempts = p.attempts + 1,
         solved = p.solved + case when coalesce(p_solved, false) then 1 else 0 end,
         hints_used = p.hints_used + v_hints,
         daily_days = v_days,
         updated_at = now()
   where p.owner_id = v_owner;

  insert into public.puzzle_attempts (owner_id, puzzle_id, solved, hints_used, rating_before, rating_after)
  values (v_owner, p_puzzle_id, coalesce(p_solved, false), v_hints, v_rating, v_new);

  return query select v_new, v_delta, v_attempts + 1,
    (select p.solved from public.puzzle_progress p where p.owner_id = v_owner),
    v_days;
end;
$$;

revoke all on function public.record_puzzle_attempt(text, boolean, smallint, date) from public;
grant execute on function public.record_puzzle_attempt(text, boolean, smallint, date) to authenticated;

-- ---------------------------------------------------------------------------
-- Grants: row level security decides which rows, these decide which verbs.
-- The browser may read its own progress and attempts; it may not write either table,
-- because every write goes through record_puzzle_attempt().
-- ---------------------------------------------------------------------------
grant usage on schema public to authenticated;
grant select on public.puzzle_progress to authenticated;
grant select on public.puzzle_attempts to authenticated;
