-- NAQLA chess: private invite links (spec 5.6, "دعوة صديق" and "اللعب برمز دعوة خاص").
--
-- A player creates an invite and gets a short code; the link carries only the code. Anyone who
-- opens it sees what the invite is for, and the first signed-in player who accepts gets the game
-- and becomes black. The host is always white. Codes expire after 30 minutes and can only be
-- accepted once. As everywhere else in online play, the browser cannot write these rows: the
-- functions below are SECURITY DEFINER and need the endpoint's shared secret.
--
-- Apply with: psql / Supabase SQL editor. Safe to re-run.

create or replace function public.online_create_invite(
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
  v_code text;
  v_expires timestamptz := now() + interval '30 minutes';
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

  -- One open invite per host and control: re-creating replaces the old one.
  update public.game_invites set status = 'cancelled'
  where host_id = v_user and status = 'open';

  loop
    v_code := substr(md5(random()::text || clock_timestamp()::text), 1, 10);
    exit when not exists (select 1 from public.game_invites where code = v_code);
  end loop;

  insert into public.game_invites (code, host_id, time_category, initial_ms, increment_ms, rated, status, expires_at)
  values (v_code, v_user, p_category, p_initial_ms, coalesce(p_increment_ms, 0), coalesce(p_rated, false), 'open', v_expires);

  return jsonb_build_object('code', v_code, 'expiresAt', v_expires);
end;
$$;

create or replace function public.online_invite_preview(p_secret text, p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public, private
as $$
declare
  v_user uuid := auth.uid();
  v_invite public.game_invites%rowtype;
  v_host_name text;
  v_status text;
begin
  perform private.require_secret(p_secret);
  if v_user is null then
    raise exception 'not-signed-in' using errcode = '42501';
  end if;

  select * into v_invite from public.game_invites where code = lower(trim(p_code));
  if not found then
    raise exception 'invite-not-found' using errcode = 'P0002';
  end if;

  v_status := v_invite.status;
  if v_status = 'open' and v_invite.expires_at <= now() then
    v_status := 'expired';
  end if;

  select coalesce(display_name, handle) into v_host_name from public.public_profiles where id = v_invite.host_id;

  return jsonb_build_object(
    'status', v_status,
    'category', v_invite.time_category,
    'initialMs', v_invite.initial_ms,
    'incrementMs', v_invite.increment_ms,
    'rated', v_invite.rated,
    'hostName', v_host_name,
    'isHost', v_invite.host_id = v_user,
    'gameId', v_invite.game_id
  );
end;
$$;

create or replace function public.online_accept_invite(p_secret text, p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public, private
as $$
declare
  v_user uuid := auth.uid();
  v_invite public.game_invites%rowtype;
  v_game_id uuid;
begin
  perform private.require_secret(p_secret);
  if v_user is null then
    raise exception 'not-signed-in' using errcode = '42501';
  end if;

  select * into v_invite from public.game_invites where code = lower(trim(p_code)) for update;
  if not found then
    raise exception 'invite-not-found' using errcode = 'P0002';
  end if;
  if v_invite.status <> 'open' then
    raise exception 'invite-not-open' using errcode = 'P0003';
  end if;
  if v_invite.expires_at <= now() then
    update public.game_invites set status = 'expired' where code = v_invite.code;
    raise exception 'invite-expired' using errcode = 'P0011';
  end if;
  if v_invite.host_id = v_user then
    raise exception 'own-invite' using errcode = 'P0012';
  end if;

  insert into public.online_games (
    white_id, black_id, status, rated, time_category, initial_ms, increment_ms,
    white_ms, black_ms, turn, fen, ply, last_move_at, started_at, invite_code
  ) values (
    v_invite.host_id, v_user, 'active', v_invite.rated, v_invite.time_category, v_invite.initial_ms, v_invite.increment_ms,
    v_invite.initial_ms, v_invite.initial_ms, 'w', 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', 0, now(), now(), v_invite.code
  )
  returning id into v_game_id;

  update public.game_invites
  set status = 'accepted', guest_id = v_user, game_id = v_game_id
  where code = v_invite.code;

  return jsonb_build_object('gameId', v_game_id);
end;
$$;

revoke all on function public.online_create_invite(text, text, integer, integer, boolean) from public, anon;
revoke all on function public.online_invite_preview(text, text) from public, anon;
revoke all on function public.online_accept_invite(text, text) from public, anon;

grant execute on function public.online_create_invite(text, text, integer, integer, boolean) to authenticated;
grant execute on function public.online_invite_preview(text, text) to authenticated;
grant execute on function public.online_accept_invite(text, text) to authenticated;
