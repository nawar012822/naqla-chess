CREATE OR REPLACE FUNCTION public.tournament_detail(p_tournament_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  t public.tournaments;
  result jsonb;
begin
  select * into t from public.tournaments where id = p_tournament_id;
  if not found then
    return null;
  end if;
  if t.visibility = 'private'
     and t.created_by is distinct from auth.uid()
     and not exists (select 1 from public.tournament_entries e where e.tournament_id = t.id and e.user_id = auth.uid()) then
    return null;
  end if;
  select jsonb_build_object(
    'tournament', jsonb_build_object(
      'id', t.id, 'name', t.name, 'description', t.description, 'format', t.format,
      'time_control', t.time_control, 'max_players', t.max_players, 'rounds_planned', t.rounds_planned,
      'registration_opens_at', t.registration_opens_at, 'starts_at', t.starts_at, 'status', t.status,
      'cancel_reason', t.cancel_reason,
      'visibility', t.visibility,
      'invite_code', case when t.created_by = auth.uid() then t.invite_code end,
      'players', (select count(*)::int from public.tournament_entries e where e.tournament_id = t.id and e.status = 'registered'),
      'my_entry', (select e.status from public.tournament_entries e where e.tournament_id = t.id and e.user_id = auth.uid()),
      'can_manage', (auth.uid() is not null and (t.created_by = auth.uid() or public.can_organize_tournaments()))
    ),
    'rounds', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', r.id, 'round_no', r.round_no, 'status', r.status,
        'pairings', coalesce((
          select jsonb_agg(jsonb_build_object(
            'id', b.id, 'board_no', b.board_no,
            'white_id', b.white_id, 'black_id', b.black_id,
            'white_name', (select coalesce(nullif(btrim(pr.display_name), ''), 'لاعب') from public.profiles pr where pr.id = b.white_id),
            'black_name', (select coalesce(nullif(btrim(pr.display_name), ''), 'لاعب') from public.profiles pr where pr.id = b.black_id),
            'result', b.result, 'result_status', b.result_status,
            'reported_by', b.reported_by, 'confirmed_by', b.confirmed_by,
            'game_id', (select g.id from public.online_games g where g.pairing_id = b.id order by g.created_at desc limit 1),
            'game_status', (select g.status from public.online_games g where g.pairing_id = b.id order by g.created_at desc limit 1)
          ) order by b.board_no)
          from public.tournament_pairings b where b.round_id = r.id
        ), '[]'::jsonb)
      ) order by r.round_no)
      from public.tournament_rounds r where r.tournament_id = t.id
    ), '[]'::jsonb),
    'standings', coalesce((
      select jsonb_agg(jsonb_build_object(
        'user_id', s.user_id, 'display_name', s.display_name, 'played', s.played,
        'wins', s.wins, 'draws', s.draws, 'losses', s.losses,
        'points', s.points, 'buchholz', s.buchholz, 'rank', s."rank", 'is_champion', s.is_champion, 'is_qualified', s.is_qualified
      ) order by s."rank")
      from public.tournament_standings(t.id) s
    ), '[]'::jsonb)
  ) into result;
  return result;
end;
$function$;
