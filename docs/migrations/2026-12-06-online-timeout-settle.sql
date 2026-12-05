-- A clock that runs out has to end the game on the server, not only in the browser that happens to
-- be watching. Until now an abandoned game stayed active forever: the player whose time ran out
-- never lost, the row sat open, and the same player could not be paired again because matchmaking
-- will not start a second live game. The settlement is a pure function of the stored row (the clock
-- is last_move_at plus the remaining milliseconds), so any read can apply it and every path agrees.

create or replace function private.settle_expired_online_games(p_user uuid default null, p_game_id uuid default null)
returns integer
language plpgsql
security definer
set search_path to 'public', 'private'
as $function$
declare
  g public.online_games%rowtype;
  v_base integer;
  v_remaining integer;
  v_result text;
  v_settled integer := 0;
begin
  for g in
    select * from public.online_games
    where status = 'active'
      and (p_game_id is null or id = p_game_id)
      and (p_user is null or white_id = p_user or black_id = p_user)
    order by id
    for update
  loop
    v_base := case when g.turn = 'w' then g.white_ms else g.black_ms end;
    v_remaining := v_base - (extract(epoch from (now() - coalesce(g.last_move_at, g.started_at, g.created_at))) * 1000)::integer;
    continue when v_remaining > 0;

    -- The side to move ran out, so the other side wins on time. Same shape online_claim_timeout writes.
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
    where id = g.id;
    v_settled := v_settled + 1;
  end loop;
  return v_settled;
end;
$function$;

revoke all on function private.settle_expired_online_games(uuid, uuid) from public;

-- The caller's own dead games, for the dashboard read and for the moment before matchmaking.
create or replace function public.settle_my_expired_online_games()
returns integer
language sql
security definer
set search_path to 'public', 'private'
as $function$
  select case when auth.uid() is null then 0 else private.settle_expired_online_games(auth.uid(), null) end;
$function$;

-- One game, for a game page that was just opened. It settles and reports the outcome; it never
-- returns the row, so opening someone else's game reveals nothing beyond the fact that it ended.
create or replace function public.settle_online_game(p_game_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'private'
as $function$
declare
  v_settled integer;
  g public.online_games%rowtype;
begin
  if auth.uid() is null then
    raise exception 'not-signed-in' using errcode = '42501';
  end if;
  v_settled := private.settle_expired_online_games(null, p_game_id);
  select * into g from public.online_games where id = p_game_id;
  if not found then
    return jsonb_build_object('settled', false, 'status', null);
  end if;
  return jsonb_build_object('settled', v_settled > 0, 'status', g.status, 'result', g.result, 'reason', g.result_reason);
end;
$function$;

revoke all on function public.settle_my_expired_online_games() from public;
revoke all on function public.settle_online_game(uuid) from public;
grant execute on function public.settle_my_expired_online_games() to authenticated;
grant execute on function public.settle_online_game(uuid) to authenticated;

-- Matchmaking settles the player's own dead games before it looks for an opponent, so a player
-- whose last game ran out is paired instead of being held out by a row nobody closed.
create or replace function public.online_queue_join(p_secret text, p_category text, p_initial_ms integer, p_increment_ms integer, p_rated boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private'
AS $function$
declare
  v_user uuid := auth.uid();
  v_opponent public.matchmaking_queue%rowtype;
  v_game_id uuid;
begin
  perform private.require_secret(p_secret);
  if v_user is null then
    raise exception 'not-signed-in' using errcode = '42501';
  end if;
  if p_initial_ms is null or p_initial_ms < 10000 or p_initial_ms > 10800000 then
    raise exception 'bad-time-control' using errcode = '22023';
  end if;
  if p_category not in ('bullet', 'blitz', 'rapid', 'classical') then
    raise exception 'bad-category' using errcode = '22023';
  end if;

  -- A game whose clock ran out is finished before this player is queued (see the settle section above).
  perform private.settle_expired_online_games(v_user, null);

  -- Re-joining replaces any previous entry for this player.
  delete from public.matchmaking_queue where user_id = v_user;

  select * into v_opponent
  from public.matchmaking_queue
  where user_id <> v_user
    and time_category = p_category
    and initial_ms = p_initial_ms
    and increment_ms = coalesce(p_increment_ms, 0)
    and rated = coalesce(p_rated, false)
    and game_id is null
    and joined_at > now() - interval '10 minutes'
  order by joined_at
  for update skip locked
  limit 1;

  if found then
    insert into public.online_games (
      white_id, black_id, status, rated, time_category, initial_ms, increment_ms,
      white_ms, black_ms, turn, fen, ply, last_move_at, started_at
    ) values (
      v_opponent.user_id, v_user, 'active', coalesce(p_rated, false), p_category, p_initial_ms, coalesce(p_increment_ms, 0),
      p_initial_ms, p_initial_ms, 'w', 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', 0, now(), now()
    )
    returning id into v_game_id;

    update public.matchmaking_queue set game_id = v_game_id where user_id = v_opponent.user_id;
    return jsonb_build_object('status', 'matched', 'gameId', v_game_id, 'color', 'b');
  end if;

  insert into public.matchmaking_queue (user_id, time_category, initial_ms, increment_ms, rated, joined_at)
  values (v_user, p_category, p_initial_ms, coalesce(p_increment_ms, 0), coalesce(p_rated, false), now());

  return jsonb_build_object('status', 'queued');
end;
$function$;
