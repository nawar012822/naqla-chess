-- 5.16 admin: an organizer or admin confirming a tournament result now leaves an audit row
-- (who, which tournament and game, which result). The confirmation rules are unchanged.
-- Replaces one function; nothing else.

CREATE OR REPLACE FUNCTION public.report_result(p_pairing_id uuid, p_result text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  b public.tournament_pairings;
  t public.tournaments;
  is_organizer boolean;
begin
  if auth.uid() is null then raise exception 'sign in first' using errcode = '42501'; end if;
  if p_result not in ('1-0', '0-1', '1/2-1/2') then
    raise exception 'unknown result' using errcode = '22023';
  end if;
  select * into b from public.tournament_pairings where id = p_pairing_id;
  if not found then raise exception 'no such game' using errcode = 'P0002'; end if;
  select tt.* into t from public.tournament_rounds r join public.tournaments tt on tt.id = r.tournament_id where r.id = b.round_id;
  is_organizer := (t.created_by = auth.uid() or public.can_organize_tournaments());
  if not (is_organizer or auth.uid() = b.white_id or auth.uid() = b.black_id) then
    raise exception 'only the two players or the organizer can report this game' using errcode = '42501';
  end if;
  if t.status <> 'running' then
    raise exception 'this tournament is not running' using errcode = '22023';
  end if;
  if b.result_status = 'confirmed' then
    raise exception 'this result is already confirmed' using errcode = '22023';
  end if;

  update public.tournament_pairings
    set result = p_result,
        result_status = case when is_organizer then 'confirmed' else 'reported' end,
        reported_by = auth.uid(),
        confirmed_by = case when is_organizer then auth.uid() else null end
    where id = p_pairing_id;

  if is_organizer then
    insert into public.audit_log (actor_id, action, detail)
    values (auth.uid(), 'tournament.result_confirmed',
            jsonb_build_object('tournament', t.id, 'pairing', p_pairing_id, 'result', p_result,
                               'white', b.white_id, 'black', b.black_id));
  end if;

  return jsonb_build_object('status', case when is_organizer then 'confirmed' else 'reported' end);
end;
$function$;
