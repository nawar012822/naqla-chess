-- NAQLA chess: the write path for a live online game.
--
-- The browser can only SELECT games, moves and ratings. Every state change goes through one of
-- the functions below, which are SECURITY DEFINER and refuse to run without the shared secret
-- that only the serverless endpoint holds (spec 7.3). The endpoint checks the chess rules with
-- the tested TypeScript engine; these functions re-check identity, turn, ply and the clock from
-- the stored row inside a row lock, so a stale or forged request cannot move a game forward.
--
-- Apply with: psql / Supabase SQL editor. Safe to re-run.

create schema if not exists private;
revoke all on schema private from anon, authenticated;

create table if not exists private.api_secrets (
  name text primary key,
  value text not null,
  created_at timestamptz not null default now()
);
revoke all on private.api_secrets from anon, authenticated;

-- Draw offers live on the game row: one open offer at a time.
alter table public.online_games add column if not exists draw_offered_by uuid;
alter table public.online_games add column if not exists draw_offered_at timestamptz;

-- A game can only be rated once per player, even if two requests race.
-- A plain unique index (not partial): ON CONFLICT can only infer a partial index when the
-- statement repeats its predicate, and NULL game ids are still allowed to repeat.
create unique index if not exists rating_history_game_user
  on public.rating_history (game_id, user_id);

create or replace function private.require_secret(p_secret text)
returns void
language plpgsql
security definer
set search_path = private
as $$
declare
  v_value text;
begin
  select value into v_value from private.api_secrets where name = 'write';
  if v_value is null or p_secret is null or p_secret <> v_value then
    raise exception 'unauthorized' using errcode = '42501';
  end if;
end;
$$;

-- Applies rating rows the endpoint computed with the tested Glicko-2 code.
-- p_ratings: {"category":"blitz","rows":[{"userId":..,"before":..,"after":..,"devBefore":..,"devAfter":..,"volatility":..,"result":"win"}]}
create or replace function private.apply_ratings(p_game_id uuid, p_ratings jsonb)
returns void
language plpgsql
security definer
set search_path = public, private
as $$
declare
  v_category text := p_ratings->>'category';
  r jsonb;
begin
  if v_category is null then
    raise exception 'missing-category' using errcode = '22023';
  end if;
  for r in select * from jsonb_array_elements(coalesce(p_ratings->'rows', '[]'::jsonb)) loop
    insert into public.user_ratings (user_id, category, rating, deviation, volatility, games, updated_at)
    values (
      (r->>'userId')::uuid,
      v_category,
      (r->>'after')::numeric,
      (r->>'devAfter')::numeric,
      coalesce((r->>'volatility')::numeric, 0.06),
      1,
      now()
    )
    on conflict (user_id, category) do update set
      rating = excluded.rating,
      deviation = excluded.deviation,
      volatility = excluded.volatility,
      games = public.user_ratings.games + 1,
      updated_at = now();

    insert into public.rating_history (user_id, category, game_id, rating_before, rating_after, deviation_before, deviation_after, result)
    values (
      (r->>'userId')::uuid,
      v_category,
      p_game_id,
      (r->>'before')::numeric,
      (r->>'after')::numeric,
      (r->>'devBefore')::numeric,
      (r->>'devAfter')::numeric,
      r->>'result'
    )
    on conflict (game_id, user_id) do nothing;
  end loop;
end;
$$;

-- Reads the current ratings the endpoint needs before a rated game ends.
create or replace function public.online_read_ratings(p_secret text, p_user_ids uuid[], p_category text)
returns jsonb
language plpgsql
security definer
set search_path = public, private
as $$
begin
  perform private.require_secret(p_secret);
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'userId', user_id,
      'rating', rating,
      'deviation', deviation,
      'volatility', volatility,
      'games', games
    ))
    from public.user_ratings
    where user_id = any(p_user_ids) and category = p_category
  ), '[]'::jsonb);
end;
$$;

-- One accepted move: the endpoint has already proved the move is legal chess.
create or replace function public.online_apply_move(
  p_secret text,
  p_game_id uuid,
  p_uci text,
  p_san text,
  p_fen_after text,
  p_turn text,
  p_ply integer,
  p_clock_ms integer,
  p_white_ms integer,
  p_black_ms integer,
  p_status text,
  p_result text,
  p_result_reason text,
  p_ratings jsonb default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, private
as $$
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

  if p_ratings is not null then
    perform private.apply_ratings(p_game_id, p_ratings);
  end if;

  return jsonb_build_object('ok', true, 'ply', p_ply, 'turn', p_turn, 'status', p_status);
end;
$$;

create or replace function public.online_resign(p_secret text, p_game_id uuid, p_ratings jsonb default null)
returns jsonb
language plpgsql
security definer
set search_path = public, private
as $$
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

  if p_ratings is not null then
    perform private.apply_ratings(p_game_id, p_ratings);
  end if;

  return jsonb_build_object('ok', true, 'result', v_result, 'reason', 'resignation');
end;
$$;

create or replace function public.online_offer_draw(p_secret text, p_game_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, private
as $$
declare
  g public.online_games%rowtype;
  v_user uuid := auth.uid();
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

  update public.online_games set draw_offered_by = v_user, draw_offered_at = now() where id = p_game_id;
  return jsonb_build_object('ok', true, 'offeredBy', v_user);
end;
$$;

create or replace function public.online_answer_draw(p_secret text, p_game_id uuid, p_accept boolean, p_ratings jsonb default null)
returns jsonb
language plpgsql
security definer
set search_path = public, private
as $$
declare
  g public.online_games%rowtype;
  v_user uuid := auth.uid();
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
  if g.draw_offered_by is null then
    raise exception 'no-offer' using errcode = 'P0008';
  end if;
  if g.draw_offered_by = v_user then
    raise exception 'own-offer' using errcode = 'P0009';
  end if;

  if p_accept then
    update public.online_games set
      status = 'finished',
      result = 'draw',
      result_reason = 'draw_agreed',
      ended_at = now(),
      last_move_at = now(),
      draw_offered_by = null,
      draw_offered_at = null
    where id = p_game_id;
    if p_ratings is not null then
      perform private.apply_ratings(p_game_id, p_ratings);
    end if;
    return jsonb_build_object('ok', true, 'accepted', true, 'result', 'draw', 'reason', 'draw_agreed');
  end if;

  update public.online_games set draw_offered_by = null, draw_offered_at = null where id = p_game_id;
  return jsonb_build_object('ok', true, 'accepted', false);
end;
$$;

create or replace function public.online_claim_timeout(p_secret text, p_game_id uuid, p_ratings jsonb default null)
returns jsonb
language plpgsql
security definer
set search_path = public, private
as $$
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

  if p_ratings is not null then
    perform private.apply_ratings(p_game_id, p_ratings);
  end if;

  return jsonb_build_object('ok', true, 'result', v_result, 'reason', 'timeout');
end;
$$;

revoke all on function public.online_read_ratings(text, uuid[], text) from public, anon;
revoke all on function public.online_apply_move(text, uuid, text, text, text, text, integer, integer, integer, integer, text, text, text, jsonb) from public, anon;
revoke all on function public.online_resign(text, uuid, jsonb) from public, anon;
revoke all on function public.online_offer_draw(text, uuid) from public, anon;
revoke all on function public.online_answer_draw(text, uuid, boolean, jsonb) from public, anon;
revoke all on function public.online_claim_timeout(text, uuid, jsonb) from public, anon;

grant execute on function public.online_read_ratings(text, uuid[], text) to authenticated;
grant execute on function public.online_apply_move(text, uuid, text, text, text, text, integer, integer, integer, integer, text, text, text, jsonb) to authenticated;
grant execute on function public.online_resign(text, uuid, jsonb) to authenticated;
grant execute on function public.online_offer_draw(text, uuid) to authenticated;
grant execute on function public.online_answer_draw(text, uuid, boolean, jsonb) to authenticated;
grant execute on function public.online_claim_timeout(text, uuid, jsonb) to authenticated;
