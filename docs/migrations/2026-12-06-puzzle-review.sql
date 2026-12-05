-- NAQLA Chess: per-puzzle rating and Leitner spaced repetition.
--
-- Additive only. Two new tables and one new function; nothing that exists is altered, and
-- record_puzzle_attempt() keeps its exact signature and behaviour, so a client that still calls it
-- is unaffected.
--
-- Rules kept here:
--   * the browser still never writes a rating: record_puzzle_attempt_v2() is security definer, it
--     reads the catalogue rating itself and returns both numbers;
--   * the per-puzzle rating is the player's own strength on that position, kept apart from the
--     overall rating so one hard puzzle cannot drag the whole profile;
--   * repetition is Leitner: a clean solve moves the card one box up, a solve that needed a hint
--     keeps it where it is, a failure sends it back to the first box, and the next review is
--     today plus the interval of the box (0, 2, 5, 10, 21 days);
--   * every user row is owner-only through row level security, and no policy lets a client write a
--     rating, a box or a due date directly.

-- ---------------------------------------------------------------------------
-- puzzle_skill: one row per player and puzzle, the player's rating on that position
-- ---------------------------------------------------------------------------
create table if not exists public.puzzle_skill (
  owner_id uuid not null references auth.users (id) on delete cascade,
  puzzle_id text not null,
  rating integer not null check (rating between 400 and 2400),
  attempts integer not null default 0 check (attempts >= 0),
  solved integer not null default 0 check (solved >= 0),
  updated_at timestamptz not null default now(),
  primary key (owner_id, puzzle_id)
);

alter table public.puzzle_skill enable row level security;

drop policy if exists "puzzle skill is visible to its owner" on public.puzzle_skill;
create policy "puzzle skill is visible to its owner"
  on public.puzzle_skill for select
  to authenticated
  using (owner_id = auth.uid());

revoke all on public.puzzle_skill from anon;
grant select on public.puzzle_skill to authenticated;

-- ---------------------------------------------------------------------------
-- puzzle_review: the Leitner card for one player and puzzle
-- ---------------------------------------------------------------------------
create table if not exists public.puzzle_review (
  owner_id uuid not null references auth.users (id) on delete cascade,
  puzzle_id text not null,
  box smallint not null default 1 check (box between 1 and 5),
  due_on date not null default current_date,
  last_result text not null default 'solved' check (last_result in ('solved', 'hint', 'failed')),
  updated_at timestamptz not null default now(),
  primary key (owner_id, puzzle_id)
);

create index if not exists puzzle_review_due_idx on public.puzzle_review (owner_id, due_on);

alter table public.puzzle_review enable row level security;

drop policy if exists "puzzle review is visible to its owner" on public.puzzle_review;
create policy "puzzle review is visible to its owner"
  on public.puzzle_review for select
  to authenticated
  using (owner_id = auth.uid());

revoke all on public.puzzle_review from anon;
grant select on public.puzzle_review to authenticated;

-- ---------------------------------------------------------------------------
-- record_puzzle_attempt_v2: the whole result of one attempt, in one round trip
--
-- The overall rating is delegated to record_puzzle_attempt() so there is one copy of that rule.
-- This function adds the per-puzzle rating and the repetition card.
-- ---------------------------------------------------------------------------
create or replace function public.record_puzzle_attempt_v2(
  p_puzzle_id text,
  p_solved boolean,
  p_hints smallint default 0,
  p_day date default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner uuid := auth.uid();
  v_rating integer;
  v_delta integer;
  v_attempts integer;
  v_solved integer;
  v_days date[];
  v_puzzle_rating integer;
  v_skill integer;
  v_skill_attempts integer;
  v_skill_solved integer;
  v_score numeric;
  v_expected numeric;
  v_k numeric;
  v_skill_delta integer;
  v_new_skill integer;
  v_result text;
  v_box smallint;
  v_due date;
begin
  if v_owner is null then
    raise exception 'not-signed-in' using errcode = '28000';
  end if;

  -- The overall rating, the attempt row and the daily streak stay exactly as they were.
  select r.rating, r.delta, r.attempts, r.solved, r.daily_days
    into v_rating, v_delta, v_attempts, v_solved, v_days
    from public.record_puzzle_attempt(p_puzzle_id, p_solved, p_hints, p_day) as r;

  select p.rating into v_puzzle_rating
    from public.puzzles p
   where p.id = p_puzzle_id and p.active;

  v_score := case when not coalesce(p_solved, false) then 0 when greatest(coalesce(p_hints, 0), 0) > 0 then 0.5 else 1 end;
  v_result := case when not coalesce(p_solved, false) then 'failed' when greatest(coalesce(p_hints, 0), 0) > 0 then 'hint' else 'solved' end;

  -- The player's own rating on this position.
  insert into public.puzzle_skill (owner_id, puzzle_id, rating, attempts, solved)
  values (v_owner, p_puzzle_id, v_puzzle_rating, 0, 0)
  on conflict (owner_id, puzzle_id) do nothing;

  select s.rating, s.attempts, s.solved
    into v_skill, v_skill_attempts, v_skill_solved
    from public.puzzle_skill s
   where s.owner_id = v_owner and s.puzzle_id = p_puzzle_id
     for update;

  v_k := case when v_skill_attempts < 3 then 40 when v_skill_attempts < 10 then 24 else 16 end;
  v_expected := 1.0 / (1.0 + power(10.0, (v_puzzle_rating - v_skill) / 400.0));
  v_skill_delta := round(v_k * (v_score - v_expected));
  v_new_skill := least(2400, greatest(400, v_skill + v_skill_delta));

  update public.puzzle_skill s
     set rating = v_new_skill,
         attempts = s.attempts + 1,
         solved = s.solved + case when coalesce(p_solved, false) then 1 else 0 end,
         updated_at = now()
   where s.owner_id = v_owner and s.puzzle_id = p_puzzle_id;

  -- The repetition card.
  insert into public.puzzle_review (owner_id, puzzle_id, box, due_on, last_result)
  values (v_owner, p_puzzle_id, 1, current_date, v_result)
  on conflict (owner_id, puzzle_id) do nothing;

  select r.box into v_box
    from public.puzzle_review r
   where r.owner_id = v_owner and r.puzzle_id = p_puzzle_id
     for update;

  v_box := case
             when v_result = 'failed' then 1::smallint
             when v_result = 'hint' then v_box
             else least(5, v_box + 1)::smallint
           end;
  v_due := current_date + (array[0, 2, 5, 10, 21])[v_box];

  update public.puzzle_review r
     set box = v_box,
         due_on = v_due,
         last_result = v_result,
         updated_at = now()
   where r.owner_id = v_owner and r.puzzle_id = p_puzzle_id;

  return jsonb_build_object(
    'rating', v_rating,
    'delta', v_delta,
    'attempts', v_attempts,
    'solved', v_solved,
    'dailyDays', to_jsonb(v_days),
    'puzzleRating', v_new_skill,
    'puzzleDelta', v_new_skill - v_skill,
    'box', v_box,
    'dueOn', v_due,
    'result', v_result
  );
end;
$$;

revoke all on function public.record_puzzle_attempt_v2(text, boolean, smallint, date) from public;
revoke all on function public.record_puzzle_attempt_v2(text, boolean, smallint, date) from anon;
grant execute on function public.record_puzzle_attempt_v2(text, boolean, smallint, date) to authenticated;
