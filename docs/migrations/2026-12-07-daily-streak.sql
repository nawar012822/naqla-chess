-- NAQLA Chess: the daily streak belongs to the account, not only to the device.
--
-- Additive: this replaces one function body and touches no table, no row and no policy.
-- record_puzzle_attempt_v2() calls record_puzzle_attempt(), so the app needs no change.
--
-- Why: the old body only counted a day when the solved puzzle matched the row in
-- daily_challenges for that day. That row was written once, by the first player, from the bank
-- as it was then; after the bank grew, the row named a puzzle the site no longer served, so a
-- signed-in player solved the daily and the day was never recorded. The streak stayed at zero
-- on the account while the device counted it.
--
-- The rule now: solving an active puzzle of level 1 to 3 on a day you call the daily counts that
-- day. The server still decides, the browser still cannot write a streak directly.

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
  v_puzzle_level smallint;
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

  select p.rating, p.level into v_puzzle_rating, v_puzzle_level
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

  -- The daily streak.
  --
  -- A day counts when the player solved the daily and the puzzle is one the daily can be drawn
  -- from (an active puzzle of level 1 to 3). The row in daily_challenges is kept as the record of
  -- what was served that day, but it is no longer what decides the streak: a row written before
  -- the bank grew used to disagree with the puzzle the site actually served, and that silently
  -- swallowed the streak of every signed-in player.
  if p_day is not null and coalesce(p_solved, false) and not (p_day = any (v_days)) then
    if v_puzzle_level is not null and v_puzzle_level <= 3 then
      v_days := array_append(v_days, p_day);
    end if;
    insert into public.daily_challenges (day, puzzle_id) values (p_day, p_puzzle_id)
    on conflict (day) do nothing;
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
