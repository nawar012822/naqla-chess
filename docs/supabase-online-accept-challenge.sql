-- Accepting a challenge creates the live game. The browser cannot insert into online_games at
-- all, so this security-definer function is the single entry point (spec 7.2, 7.3).
-- Contract with the friends/challenges layer: they own game_challenges and its UI; this
-- function owns the game row and marks the challenge accepted in the same transaction.

create or replace function public.time_category_for(p_initial_ms integer, p_increment_ms integer)
returns text
language sql
immutable
as $$
  select case
    when (p_initial_ms / 1000.0 + (p_increment_ms / 1000.0) * 40) < 180 then 'bullet'
    when (p_initial_ms / 1000.0 + (p_increment_ms / 1000.0) * 40) < 600 then 'blitz'
    when (p_initial_ms / 1000.0 + (p_increment_ms / 1000.0) * 40) < 1800 then 'rapid'
    else 'classical'
  end;
$$;

create or replace function public.accept_challenge(p_challenge_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_challenge public.game_challenges;
  v_white uuid;
  v_black uuid;
  v_game_id uuid;
  v_category text;
begin
  if v_uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;

  select * into v_challenge from public.game_challenges where id = p_challenge_id for update;
  if not found then
    raise exception 'challenge not found' using errcode = 'P0002';
  end if;
  if v_challenge.opponent_id <> v_uid then
    raise exception 'only the challenged player can accept' using errcode = '42501';
  end if;
  if v_challenge.status <> 'pending' then
    raise exception 'challenge is %', v_challenge.status using errcode = 'P0001';
  end if;
  if v_challenge.expires_at <= now() then
    update public.game_challenges set status = 'expired', responded_at = now() where id = p_challenge_id;
    raise exception 'challenge expired' using errcode = 'P0001';
  end if;

  -- color_choice is the challenger's colour; random is resolved here so the client cannot pick.
  if v_challenge.color_choice = 'white' then
    v_white := v_challenge.challenger_id; v_black := v_challenge.opponent_id;
  elsif v_challenge.color_choice = 'black' then
    v_white := v_challenge.opponent_id; v_black := v_challenge.challenger_id;
  else
    if random() < 0.5 then
      v_white := v_challenge.challenger_id; v_black := v_challenge.opponent_id;
    else
      v_white := v_challenge.opponent_id; v_black := v_challenge.challenger_id;
    end if;
  end if;

  -- The category is derived from the time control, never taken from the client.
  v_category := public.time_category_for(v_challenge.initial_ms, v_challenge.increment_ms);

  insert into public.online_games (
    white_id, black_id, status, rated, time_category, initial_ms, increment_ms,
    white_ms, black_ms, turn, fen, ply, last_move_at, started_at
  ) values (
    v_white, v_black, 'active', v_challenge.rated, v_category, v_challenge.initial_ms, v_challenge.increment_ms,
    v_challenge.initial_ms, v_challenge.initial_ms, 'w',
    'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', 0, now(), now()
  ) returning id into v_game_id;

  update public.game_challenges
    set status = 'accepted', game_id = v_game_id, responded_at = now()
    where id = p_challenge_id;

  return v_game_id;
end;
$$;

-- Alias for callers written against the earlier name; a game is never attached twice.
create or replace function public.attach_challenge_game(p_challenge_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_existing uuid;
begin
  select game_id into v_existing from public.game_challenges where id = p_challenge_id;
  if v_existing is not null then
    return v_existing;
  end if;
  return public.accept_challenge(p_challenge_id);
end;
$$;

revoke all on function public.accept_challenge(uuid) from public;
revoke all on function public.attach_challenge_game(uuid) from public;
grant execute on function public.accept_challenge(uuid) to authenticated;
grant execute on function public.attach_challenge_game(uuid) to authenticated;
grant execute on function public.time_category_for(integer, integer) to authenticated;
