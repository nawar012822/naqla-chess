-- NAQLA chess: quick match (spec 5.6, "اللعب السريع").
--
-- A player joins the queue for one time control; the next player asking for the same control is
-- paired with the oldest waiting opponent and both get a real game row. Pairing happens inside
-- one transaction with FOR UPDATE SKIP LOCKED, so two players cannot claim the same opponent.
-- The browser never writes the queue or the game: these functions are SECURITY DEFINER and
-- refuse to run without the endpoint's shared secret.
--
-- Apply with: psql / Supabase SQL editor. Safe to re-run.

create or replace function public.online_queue_join(
  p_secret text,
  p_category text,
  p_initial_ms integer,
  p_increment_ms integer,
  p_rated boolean
)
returns jsonb
language plpgsql
security definer
set search_path = public, private
as $$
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
$$;

create or replace function public.online_queue_status(p_secret text)
returns jsonb
language plpgsql
security definer
set search_path = public, private
as $$
declare
  v_user uuid := auth.uid();
  v_row public.matchmaking_queue%rowtype;
begin
  perform private.require_secret(p_secret);
  if v_user is null then
    raise exception 'not-signed-in' using errcode = '42501';
  end if;

  select * into v_row from public.matchmaking_queue where user_id = v_user;
  if not found then
    return jsonb_build_object('status', 'idle');
  end if;
  if v_row.game_id is not null then
    return jsonb_build_object('status', 'matched', 'gameId', v_row.game_id, 'color', 'w');
  end if;
  return jsonb_build_object('status', 'queued', 'joinedAt', v_row.joined_at);
end;
$$;

create or replace function public.online_queue_leave(p_secret text)
returns jsonb
language plpgsql
security definer
set search_path = public, private
as $$
declare
  v_user uuid := auth.uid();
begin
  perform private.require_secret(p_secret);
  if v_user is null then
    raise exception 'not-signed-in' using errcode = '42501';
  end if;
  delete from public.matchmaking_queue where user_id = v_user and game_id is null;
  return jsonb_build_object('status', 'idle');
end;
$$;

revoke all on function public.online_queue_join(text, text, integer, integer, boolean) from public, anon;
revoke all on function public.online_queue_status(text) from public, anon;
revoke all on function public.online_queue_leave(text) from public, anon;

grant execute on function public.online_queue_join(text, text, integer, integer, boolean) to authenticated;
grant execute on function public.online_queue_status(text) to authenticated;
grant execute on function public.online_queue_leave(text) to authenticated;
