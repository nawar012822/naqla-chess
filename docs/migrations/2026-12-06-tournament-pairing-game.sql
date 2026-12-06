-- A tournament pairing gets a real board. The game is created through the same shape the friends
-- challenge path already proved (accept_challenge inserts an active game with both players), and the
-- finished game writes the pairing result itself, so nobody types their own score.
alter table public.online_games
  add column if not exists pairing_id uuid unique references public.tournament_pairings(id) on delete set null;

create or replace function public.start_pairing_game(p_pairing_id uuid)
returns uuid
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_uid uuid := auth.uid();
  b public.tournament_pairings;
  t public.tournaments;
  v_game uuid;
  v_initial integer;
  v_increment integer;
  v_minutes integer;
  v_seconds integer;
begin
  if v_uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  select * into b from public.tournament_pairings where id = p_pairing_id;
  if not found then
    raise exception 'no such pairing' using errcode = 'P0002';
  end if;
  if v_uid is distinct from b.white_id and v_uid is distinct from b.black_id then
    raise exception 'not your board' using errcode = '42501';
  end if;
  select r.tournament_id into t.id from public.tournament_rounds r where r.id = b.round_id;
  select * into t from public.tournaments where id = t.id;
  if t.status <> 'running' then
    raise exception 'the tournament is not running' using errcode = '22023';
  end if;
  -- A settled board stays settled: the result is already in the standings.
  if b.result_status = 'confirmed' then
    raise exception 'this pairing is already settled' using errcode = '22023';
  end if;

  select g.id into v_game from public.online_games g
  where g.pairing_id = b.id and g.status in ('waiting', 'active')
  order by g.created_at desc limit 1;
  if v_game is not null then
    return v_game;
  end if;

  -- "3+2" means three minutes plus two seconds; anything unparseable falls back to 3+2.
  v_minutes := coalesce(nullif(split_part(t.time_control, '+', 1), '')::int, 3);
  v_seconds := coalesce(nullif(split_part(t.time_control, '+', 2), '')::int, 2);
  v_initial := v_minutes * 60000;
  v_increment := v_seconds * 1000;

  insert into public.online_games (
    white_id, black_id, status, rated, time_category, initial_ms, increment_ms,
    white_ms, black_ms, turn, fen, ply, last_move_at, started_at, pairing_id
  ) values (
    b.white_id, b.black_id, 'active', false,
    public.time_category_for(v_initial, v_increment), v_initial, v_increment,
    v_initial, v_initial, 'w',
    'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', 0, now(), now(), b.id
  ) returning id into v_game;

  return v_game;
end;
$function$;

-- The board is the record: a finished tournament game settles its pairing, confirmed, with no typing.
create or replace function public.on_online_game_settle_pairing()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_result text;
begin
  if new.pairing_id is null or new.status <> 'finished' or new.result is null then
    return new;
  end if;
  v_result := case new.result
    when 'white' then '1-0'
    when 'black' then '0-1'
    when 'draw' then '1/2-1/2'
    else null
  end;
  if v_result is null then
    return new;
  end if;
  update public.tournament_pairings
    set result = v_result, result_status = 'confirmed', updated_at = now()
    where id = new.pairing_id and result_status <> 'confirmed';
  return new;
end;
$function$;

drop trigger if exists online_game_settle_pairing on public.online_games;
create trigger online_game_settle_pairing
  after update of status on public.online_games
  for each row
  when (new.status = 'finished')
  execute function public.on_online_game_settle_pairing();
