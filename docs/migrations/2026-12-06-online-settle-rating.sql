-- A game that dies unattended must be rated, or a losing player can escape the rating loss by
-- letting the clock run out. The settlement therefore rates both players itself, from the stored
-- ratings, with the same Glicko-2 update the normal path uses - computed here, in the database,
-- so nothing about the result depends on what a client sends.

create or replace function private.glicko2_f(x numeric, a numeric, phi_sq numeric, delta_sq numeric, v numeric, tau numeric)
returns numeric
language sql
immutable
as $function$
  select (exp(x) * (delta_sq - phi_sq - v - exp(x))) / (2 * power(phi_sq + v + exp(x), 2)) - (x - a) / (tau * tau);
$function$;

create or replace function private.glicko2_update(
  p_rating numeric, p_dev numeric, p_vol numeric,
  p_opp_rating numeric, p_opp_dev numeric, p_score numeric
) returns table (rating numeric, deviation numeric, volatility numeric)
language plpgsql
immutable
as $function$
declare
  c_scale numeric := 173.7178;
  c_tau numeric := 0.5;
  mu numeric; phi numeric; mu_o numeric; phi_o numeric;
  g_o numeric; e numeric; v numeric; delta numeric;
  v_a numeric; v_lo numeric; v_hi numeric; v_f_lo numeric; v_f_hi numeric; v_mid numeric; v_f_mid numeric;
  k integer := 1; sigma_p numeric; phi_star numeric; phi_p numeric; mu_p numeric;
  phi_sq numeric; delta_sq numeric;
begin
  mu := (p_rating - 1500) / c_scale;
  phi := p_dev / c_scale;
  mu_o := (p_opp_rating - 1500) / c_scale;
  phi_o := p_opp_dev / c_scale;
  g_o := 1 / sqrt(1 + (3 * phi_o * phi_o) / (pi() * pi()));
  e := 1 / (1 + exp(-g_o * (mu - mu_o)));
  v := 1 / (g_o * g_o * e * (1 - e));
  delta := v * g_o * (p_score - e);

  v_a := ln(p_vol * p_vol);
  phi_sq := phi * phi;
  delta_sq := delta * delta;

  if delta_sq > phi_sq + v then
    v_hi := ln(delta_sq - phi_sq - v);
  else
    while private.glicko2_f(v_a - k * c_tau, v_a, phi_sq, delta_sq, v, c_tau) < 0 and k < 100 loop
      k := k + 1;
    end loop;
    v_hi := v_a - k * c_tau;
  end if;

  v_lo := v_a;
  v_f_lo := private.glicko2_f(v_lo, v_a, phi_sq, delta_sq, v, c_tau);
  v_f_hi := private.glicko2_f(v_hi, v_a, phi_sq, delta_sq, v, c_tau);
  for i in 1..100 loop
    exit when abs(v_hi - v_lo) <= 0.000001;
    v_mid := v_lo + ((v_lo - v_hi) * v_f_lo) / (v_f_hi - v_f_lo);
    v_f_mid := private.glicko2_f(v_mid, v_a, phi_sq, delta_sq, v, c_tau);
    if v_f_mid * v_f_hi <= 0 then
      v_lo := v_hi;
      v_f_lo := v_f_hi;
    else
      v_f_lo := v_f_lo / 2;
    end if;
    v_hi := v_mid;
    v_f_hi := v_f_mid;
  end loop;

  sigma_p := exp(v_lo / 2);
  phi_star := sqrt(phi_sq + sigma_p * sigma_p);
  phi_p := 1 / sqrt(1 / (phi_star * phi_star) + 1 / v);
  mu_p := mu + phi_p * phi_p * g_o * (p_score - e);

  rating := mu_p * c_scale + 1500;
  deviation := phi_p * c_scale;
  volatility := sigma_p;
  return next;
end;
$function$;

revoke all on function private.glicko2_update(numeric, numeric, numeric, numeric, numeric, numeric) from public;
revoke all on function private.glicko2_f(numeric, numeric, numeric, numeric, numeric, numeric) from public;

/** The K cap the normal path applies: wide while a player is new, tight once established. */
create or replace function private.rating_k(p_games integer)
returns numeric
language sql
immutable
as $function$
  select case when coalesce(p_games, 0) < 20 then 40::numeric
              when coalesce(p_games, 0) < 50 then 20::numeric
              else 10::numeric end;
$function$;

revoke all on function private.rating_k(integer) from public;

-- Rates one finished rated game from the stored ratings and writes it through private.apply_ratings,
-- the same writer the played path uses, so the ladder has one history and one shape of row.
create or replace function private.rate_settled_game(p_game_id uuid)
returns void
language plpgsql
security definer
set search_path to 'public', 'private'
as $function$
declare
  g public.online_games%rowtype;
  w_rating numeric := 1200; w_dev numeric := 350; w_vol numeric := 0.06; w_games integer := 0;
  b_rating numeric := 1200; b_dev numeric := 350; b_vol numeric := 0.06; b_games integer := 0;
  w_score numeric; b_score numeric;
  w_after record; b_after record;
  w_final numeric; b_final numeric;
begin
  select * into g from public.online_games where id = p_game_id;
  if not found or not g.rated or g.white_id is null or g.black_id is null or g.result is null then
    return;
  end if;

  select coalesce(max(rating), 1200), coalesce(max(deviation), 350), coalesce(max(volatility), 0.06), coalesce(max(games), 0)
    into w_rating, w_dev, w_vol, w_games
    from public.user_ratings where user_id = g.white_id and category = g.time_category;
  select coalesce(max(rating), 1200), coalesce(max(deviation), 350), coalesce(max(volatility), 0.06), coalesce(max(games), 0)
    into b_rating, b_dev, b_vol, b_games
    from public.user_ratings where user_id = g.black_id and category = g.time_category;

  w_score := case when g.result = 'white' then 1 when g.result = 'draw' then 0.5 else 0 end;
  b_score := case when g.result = 'black' then 1 when g.result = 'draw' then 0.5 else 0 end;

  select * into w_after from private.glicko2_update(w_rating, w_dev, w_vol, b_rating, b_dev, w_score);
  select * into b_after from private.glicko2_update(b_rating, b_dev, b_vol, w_rating, w_dev, b_score);

  w_final := round(w_rating + greatest(-private.rating_k(w_games), least(private.rating_k(w_games), w_after.rating - w_rating)), 2);
  b_final := round(b_rating + greatest(-private.rating_k(b_games), least(private.rating_k(b_games), b_after.rating - b_rating)), 2);

  perform private.apply_ratings(p_game_id, jsonb_build_object(
    'category', g.time_category,
    'rows', jsonb_build_array(
      jsonb_build_object('userId', g.white_id, 'before', w_rating, 'after', w_final,
        'devBefore', w_dev, 'devAfter', round(w_after.deviation, 1), 'volatility', w_after.volatility,
        'result', case when w_score = 1 then 'win' when w_score = 0.5 then 'draw' else 'loss' end),
      jsonb_build_object('userId', g.black_id, 'before', b_rating, 'after', b_final,
        'devBefore', b_dev, 'devAfter', round(b_after.deviation, 1), 'volatility', b_after.volatility,
        'result', case when b_score = 1 then 'win' when b_score = 0.5 then 'draw' else 'loss' end)
    )
  ));
end;
$function$;

revoke all on function private.rate_settled_game(uuid) from public;

-- The settle now rates the game it finishes.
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

    perform private.rate_settled_game(g.id);
    v_settled := v_settled + 1;
  end loop;
  return v_settled;
end;
$function$;

revoke all on function private.settle_expired_online_games(uuid, uuid) from public;
