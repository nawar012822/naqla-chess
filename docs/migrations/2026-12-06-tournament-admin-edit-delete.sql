-- 5.16 admin: a tournament created by mistake must be correctable, and a used one must never vanish.
--
-- update_tournament edits a tournament that has not started yet: name, format, time control, player
-- cap, start time, rounds, description. It re-runs the same rules create_tournament enforces, plus one
-- of its own: the player cap cannot drop below the number already registered.
--
-- delete_tournament removes a tournament only while it is untouched: no entries, no rounds, not
-- running. Once anyone has joined or a round exists, cancel_tournament is the honest path, and this
-- function says so instead of destroying an audit trail.
--
-- Both check the caller against the database (organizer or staff role), not against the page, and both
-- write an audit_log row.

create or replace function public.update_tournament(
  p_tournament_id uuid,
  p_name text,
  p_format text,
  p_time_control text,
  p_max_players integer,
  p_starts_at timestamp with time zone,
  p_rounds integer,
  p_description text
)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  t public.tournaments;
  clean_name text := btrim(coalesce(p_name, ''));
  clean_time text := btrim(coalesce(p_time_control, ''));
  clean_description text := nullif(btrim(coalesce(p_description, '')), '');
  registered integer;
  planned integer;
begin
  if auth.uid() is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  select * into t from public.tournaments where id = p_tournament_id;
  if not found then
    raise exception 'no such tournament' using errcode = 'P0002';
  end if;
  planned := coalesce(p_rounds, t.rounds_planned);
  if not (t.created_by = auth.uid() or public.can_organize_tournaments()) then
    raise exception 'only the organizer can edit this tournament' using errcode = '42501';
  end if;
  if t.status <> 'published' then
    raise exception 'only a tournament that has not started can be edited' using errcode = '22023';
  end if;

  if length(clean_name) < 3 or length(clean_name) > 80 then
    raise exception 'name must be 3 to 80 characters' using errcode = '22023';
  end if;
  if p_format not in ('round_robin', 'swiss', 'knockout', 'friendly') then
    raise exception 'unknown format: %', p_format using errcode = '22023';
  end if;
  if clean_time = '' or length(clean_time) > 20 then
    raise exception 'time control is required' using errcode = '22023';
  end if;
  if p_max_players is null or p_max_players < 2 or p_max_players > 128 then
    raise exception 'player count must be between 2 and 128' using errcode = '22023';
  end if;
  select count(*)::int into registered from public.tournament_entries
    where tournament_id = p_tournament_id and status = 'registered';
  if p_max_players < registered then
    raise exception 'the player cap cannot drop below the % already registered', registered using errcode = '22023';
  end if;
  if p_starts_at is null or p_starts_at <= now() then
    raise exception 'start time must be in the future' using errcode = '22023';
  end if;
  if planned is null or planned < 1 or planned > 30 then
    raise exception 'rounds must be between 1 and 30' using errcode = '22023';
  end if;
  if p_format = 'knockout' and (p_max_players & (p_max_players - 1)) <> 0 then
    raise exception 'a knockout needs 2, 4, 8, 16, 32, 64 or 128 players' using errcode = '22023';
  end if;

  update public.tournaments set
    name = clean_name,
    format = p_format,
    time_control = clean_time,
    max_players = p_max_players,
    starts_at = p_starts_at,
    rounds_planned = planned,
    description = clean_description,
    updated_at = now()
  where id = p_tournament_id;

  insert into public.audit_log (actor_id, action, detail)
  values (auth.uid(), 'tournament.update', jsonb_build_object(
    'tournament', p_tournament_id,
    'before', jsonb_build_object('name', t.name, 'format', t.format, 'time_control', t.time_control,
      'max_players', t.max_players, 'starts_at', t.starts_at, 'rounds', t.rounds_planned),
    'after', jsonb_build_object('name', clean_name, 'format', p_format, 'time_control', clean_time,
      'max_players', p_max_players, 'starts_at', p_starts_at, 'rounds', planned)
  ));

  return jsonb_build_object('ok', true);
end;
$function$;

create or replace function public.delete_tournament(p_tournament_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  t public.tournaments;
  entries integer;
  rounds integer;
begin
  if auth.uid() is null then
    raise exception 'sign in first' using errcode = '42501';
  end if;
  select * into t from public.tournaments where id = p_tournament_id;
  if not found then
    raise exception 'no such tournament' using errcode = 'P0002';
  end if;
  if not (t.created_by = auth.uid() or public.can_organize_tournaments()) then
    raise exception 'only the organizer can delete this tournament' using errcode = '42501';
  end if;

  select count(*)::int into entries from public.tournament_entries where tournament_id = p_tournament_id;
  select count(*)::int into rounds from public.tournament_rounds where tournament_id = p_tournament_id;
  if entries > 0 or rounds > 0 or t.status = 'running' then
    raise exception 'this tournament has players or rounds: cancel it instead of deleting it' using errcode = '22023';
  end if;

  delete from public.tournaments where id = p_tournament_id;

  insert into public.audit_log (actor_id, action, detail)
  values (auth.uid(), 'tournament.delete', jsonb_build_object(
    'tournament', p_tournament_id, 'name', t.name, 'status', t.status, 'starts_at', t.starts_at
  ));

  return jsonb_build_object('ok', true);
end;
$function$;

grant execute on function public.update_tournament(uuid, text, text, text, integer, timestamp with time zone, integer, text) to authenticated;
grant execute on function public.delete_tournament(uuid) to authenticated;
