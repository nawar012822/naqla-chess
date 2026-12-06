-- The played path used to take its rating numbers from the browser (p_ratings), which is the same
-- exploit the settle closes behind a different door: a player could send whatever numbers they
-- liked with a resignation or a final move. All three finishing paths now rate from the stored
-- ratings through private.rate_settled_game, which writes through private.apply_ratings, so the
-- ladder keeps one writer and one history shape. The p_ratings parameter stays in the signature so
-- an older client keeps working, and it is never read.

CREATE OR REPLACE FUNCTION public.online_apply_move(p_secret text, p_game_id uuid, p_uci text, p_san text, p_fen_after text, p_turn text, p_ply integer, p_clock_ms integer, p_white_ms integer, p_black_ms integer, p_status text, p_result text, p_result_reason text, p_ratings jsonb DEFAULT NULL::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private'
AS $function$
declare
  g public.online_games%rowtype;
  v_user uuid := auth.uid();
  v_side text;
  v_base integer;
  v_remaining integer;
  v_now timestamptz := now();
begin
  perform private.require_secret(p_secret);
  if v_user is null then
    raise exception 'not-signed-in' using errcode = '42501';
  end if;

  select * into g from public.online_games where id = p_game_id for update;
  if not found then
    raise exception 'game-not-found' using errcode = 'P0002';
  end if;
  if v_user is distinct from g.white_id and v_user is distinct from g.black_id then
    raise exception 'not-a-player' using errcode = 'P0004';
  end if;
  if g.status <> 'active' then
    raise exception 'not-active' using errcode = 'P0003';
  end if;
  if p_ply <> g.ply + 1 then
    raise exception 'out-of-order' using errcode = 'P0005';
  end if;

  v_side := g.turn;
  if (v_side = 'w' and g.white_id is distinct from v_user)
     or (v_side = 'b' and g.black_id is distinct from v_user) then
    raise exception 'not-your-turn' using errcode = 'P0006';
  end if;

  v_base := case when v_side = 'w' then g.white_ms else g.black_ms end;
  v_remaining := v_base - (case when g.last_move_at is null then 0
    else (extract(epoch from (v_now - g.last_move_at)) * 1000)::integer end);
  if v_remaining <= 0 then
    raise exception 'flag-fell' using errcode = 'P0007';
  end if;

  insert into public.online_moves (game_id, ply, color, san, uci, fen_after, clock_ms, played_at)
  values (p_game_id, p_ply, v_side, p_san, p_uci, p_fen_after, p_clock_ms, v_now)
  on conflict (game_id, ply) do nothing;

  update public.online_games set
    fen = p_fen_after,
    turn = p_turn,
    ply = p_ply,
    white_ms = p_white_ms,
    black_ms = p_black_ms,
    last_move_at = v_now,
    status = p_status,
    result = p_result,
    result_reason = p_result_reason,
    ended_at = case when p_status = 'finished' then v_now else ended_at end,
    draw_offered_by = null,
    draw_offered_at = null
  where id = p_game_id;

  -- The rating update is computed here, from the stored ratings, and p_ratings is ignored: a client
  -- cannot choose its own numbers. A move that does not finish the game rates nothing.
  if p_status = 'finished' then
    perform private.rate_settled_game(p_game_id);
  end if;

  return jsonb_build_object('ok', true, 'ply', p_ply, 'turn', p_turn, 'status', p_status);
end;
$function$;

CREATE OR REPLACE FUNCTION public.online_resign(p_secret text, p_game_id uuid, p_ratings jsonb DEFAULT NULL::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private'
AS $function$
declare
  g public.online_games%rowtype;
  v_user uuid := auth.uid();
  v_result text;
begin
  perform private.require_secret(p_secret);
  if v_user is null then
    raise exception 'not-signed-in' using errcode = '42501';
  end if;
  select * into g from public.online_games where id = p_game_id for update;
  if not found then
    raise exception 'game-not-found' using errcode = 'P0002';
  end if;
  if v_user is distinct from g.white_id and v_user is distinct from g.black_id then
    raise exception 'not-a-player' using errcode = 'P0004';
  end if;
  if g.status <> 'active' then
    raise exception 'not-active' using errcode = 'P0003';
  end if;

  v_result := case when v_user = g.white_id then 'black' else 'white' end;
  update public.online_games set
    status = 'finished',
    result = v_result,
    result_reason = 'resignation',
    ended_at = now(),
    last_move_at = now(),
    draw_offered_by = null,
    draw_offered_at = null
  where id = p_game_id;

  -- Computed here from the stored ratings; p_ratings is ignored.
  perform private.rate_settled_game(p_game_id);

  return jsonb_build_object('ok', true, 'result', v_result, 'reason', 'resignation');
end;
$function$;

CREATE OR REPLACE FUNCTION public.online_claim_timeout(p_secret text, p_game_id uuid, p_ratings jsonb DEFAULT NULL::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private'
AS $function$
declare
  g public.online_games%rowtype;
  v_user uuid := auth.uid();
  v_base integer;
  v_remaining integer;
  v_result text;
begin
  perform private.require_secret(p_secret);
  if v_user is null then
    raise exception 'not-signed-in' using errcode = '42501';
  end if;
  select * into g from public.online_games where id = p_game_id for update;
  if not found then
    raise exception 'game-not-found' using errcode = 'P0002';
  end if;
  if v_user is distinct from g.white_id and v_user is distinct from g.black_id then
    raise exception 'not-a-player' using errcode = 'P0004';
  end if;
  if g.status <> 'active' then
    raise exception 'not-active' using errcode = 'P0003';
  end if;

  v_base := case when g.turn = 'w' then g.white_ms else g.black_ms end;
  v_remaining := v_base - (case when g.last_move_at is null then 0
    else (extract(epoch from (now() - g.last_move_at)) * 1000)::integer end);
  if v_remaining > 0 then
    raise exception 'not-flagged' using errcode = 'P0010';
  end if;

  v_result := case when g.turn = 'w' then 'black' else 'white' end;
  update public.online_games set
    status = 'finished',
    result = v_result,
    result_reason = 'timeout',
    white_ms = case when g.turn = 'w' then 0 else g.white_ms end,
    black_ms = case when g.turn = 'b' then 0 else g.black_ms end,
    ended_at = now(),
    draw_offered_by = null,
    draw_offered_at = null
  where id = p_game_id;

  -- Computed here from the stored ratings; p_ratings is ignored.
  perform private.rate_settled_game(p_game_id);

  return jsonb_build_object('ok', true, 'result', v_result, 'reason', 'timeout');
end;
$function$;
