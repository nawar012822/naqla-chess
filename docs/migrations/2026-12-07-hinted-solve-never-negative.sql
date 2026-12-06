-- Solving a puzzle must never cost rating, even when a hint was needed.
--
-- A hinted solve scores half a point, and against an easier puzzle the expected score is above
-- that, so the Elo arithmetic took rating away for solving the puzzle. The player that punishes is
-- a beginner on their first day. The fix: when the attempt is solved at all, the new rating is
-- never below the old one. A clean solve keeps its full gain, and a failed attempt still costs
-- rating, because a wrong try losing points is correct Elo.
--
-- Additive and safe to re-run: one function is replaced, no data is touched.

CREATE OR REPLACE FUNCTION public.record_puzzle_attempt(p_puzzle_id text, p_solved boolean, p_hints smallint DEFAULT 0, p_day date DEFAULT NULL::date)
 RETURNS TABLE(rating integer, delta integer, attempts integer, solved integer, daily_days date[])
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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

  -- Solved is never a step backwards: a hinted solve that would have lost rating stays level.
  -- A clean solve keeps its full gain, and a failed attempt still costs rating.
  if v_score > 0 and v_new < v_rating then
    v_new := v_rating;
  end if;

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
$function$

