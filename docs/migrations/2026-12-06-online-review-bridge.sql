-- Review bridge: a finished online game becomes a reviewable, shareable game row.
--
-- /analysis?game=<id> and create_post both act on public.games, while online play lives in
-- public.online_games. This migration gives each participant of a finished online game their own
-- public.games row, so the review entry and the share entry have a row that belongs to them.
--
-- Rules:
--  * Idempotent by construction: public.games already carries unique (owner_id, source, external_id),
--    so a second finish, a replayed update or a backfill cannot create a duplicate.
--  * Fires only on the transition into finished, checked on the old status.
--  * Never aborts the game write: every failure is caught and written to review_sync_failures.
--  * An empty or unusable move list is skipped and logged rather than stored.

-- 1. A saved game may now say where it came from.
alter table public.games drop constraint if exists games_source_check;
alter table public.games add constraint games_source_check
  check (source = any (array['local'::text, 'chesscom'::text, 'pgn'::text, 'online'::text]));

-- 2. Where a failed sync lands. No policies: server-only, read by the service role.
create table if not exists public.review_sync_failures (
  id bigserial primary key,
  online_game_id uuid,
  owner_id uuid,
  reason text not null,
  detail text,
  created_at timestamptz not null default now()
);
alter table public.review_sync_failures enable row level security;

-- 3. Build one participant's row.
create or replace function public.review_row_for_online_game(p_game_id uuid, p_owner uuid)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  g public.online_games;
  v_moves text;
  v_plies integer;
  v_result text;
  v_white text;
  v_black text;
  v_pgn text;
begin
  select * into g from public.online_games where id = p_game_id;
  if g.id is null or g.status <> 'finished' then
    return;
  end if;

  if p_owner is null or (p_owner <> g.white_id and p_owner <> g.black_id) then
    insert into public.review_sync_failures (online_game_id, owner_id, reason)
    values (p_game_id, p_owner, 'not-a-participant');
    return;
  end if;

  select count(*),
         string_agg(case when ord % 2 = 1 then ((ord + 1) / 2)::text || '. ' else '' end || san, ' ' order by ord)
    into v_plies, v_moves
  from (
    select san, row_number() over (order by ply) as ord
    from public.online_moves
    where game_id = p_game_id
  ) m;

  if coalesce(v_plies, 0) = 0 or v_moves is null or btrim(v_moves) = '' then
    insert into public.review_sync_failures (online_game_id, owner_id, reason, detail)
    values (p_game_id, p_owner, 'no-moves', 'the move list was empty');
    return;
  end if;

  v_result := case g.result when 'white' then '1-0' when 'black' then '0-1' when 'draw' then '1/2-1/2' else '*' end;
  v_white := coalesce((select nullif(btrim(p.display_name), '') from public.profiles p where p.id = g.white_id), 'White');
  v_black := coalesce((select nullif(btrim(p.display_name), '') from public.profiles p where p.id = g.black_id), 'Black');

  v_pgn :=
    '[Event "NAQLA online game"]' || chr(10) ||
    '[Site "naqla-chess-test.pages.dev"]' || chr(10) ||
    '[Date "' || to_char(coalesce(g.ended_at, g.created_at), 'YYYY.MM.DD') || '"]' || chr(10) ||
    '[White "' || replace(v_white, '"', '') || '"]' || chr(10) ||
    '[Black "' || replace(v_black, '"', '') || '"]' || chr(10) ||
    '[Result "' || v_result || '"]' || chr(10) ||
    '[TimeControl "' || (g.initial_ms / 1000)::text || '+' || (g.increment_ms / 1000)::text || '"]' || chr(10) ||
    '[NAQLAOnlineGameId "' || g.id::text || '"]' || chr(10) || chr(10) ||
    v_moves || ' ' || v_result;

  insert into public.games (owner_id, source, external_id, pgn, white_name, black_name, result, time_class, played_at)
  values (p_owner, 'online', g.id::text, v_pgn, v_white, v_black, v_result, g.time_category, coalesce(g.ended_at, g.created_at))
  on conflict (owner_id, source, external_id) do nothing;

exception when others then
  insert into public.review_sync_failures (online_game_id, owner_id, reason, detail)
  values (p_game_id, p_owner, 'exception', sqlerrm);
end;
$function$;

-- 4. The trigger: only the transition into finished, and it never fails the game write.
create or replace function public.on_online_game_finished()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  begin
    perform public.review_row_for_online_game(new.id, new.white_id);
    perform public.review_row_for_online_game(new.id, new.black_id);
  exception when others then
    insert into public.review_sync_failures (online_game_id, reason, detail)
    values (new.id, 'trigger-exception', sqlerrm);
  end;
  return new;
end;
$function$;

drop trigger if exists online_game_finished_review on public.online_games;
create trigger online_game_finished_review
  after update of status on public.online_games
  for each row
  when (new.status = 'finished' and old.status is distinct from 'finished')
  execute function public.on_online_game_finished();

-- 5. Server-only helpers.
revoke all on function public.review_row_for_online_game(uuid, uuid) from public, anon, authenticated;
revoke all on function public.on_online_game_finished() from public, anon, authenticated;
