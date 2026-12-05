-- Lock direct writes on matchmaking_queue and game_invites.
--
-- Both tables are written only by SECURITY DEFINER functions:
--   online_queue_join / online_queue_leave / online_queue_status
--   online_create_invite / online_invite_preview / online_accept_invite
-- No browser code reads or writes them directly (checked: no .from() on either
-- table, no realtime subscription).
--
-- The browser roles still held INSERT/UPDATE/DELETE, which let a player:
--   * insert or update their own matchmaking_queue row with any rating
--     (proven live: rating 3000 on insert, 1200 -> 2900 on update), and
--   * insert a game_invites row with a chosen guest_id and status.
--
-- After this, only the definer functions write these tables, and the server
-- sets rating, game_id, status, code and timestamps.

revoke all on public.matchmaking_queue from anon, authenticated;
revoke all on public.game_invites from anon, authenticated;

-- The definer functions run as the owner; keep the owner's access explicit.
grant select, insert, update, delete on public.matchmaking_queue to postgres;
grant select, insert, update, delete on public.game_invites to postgres;

-- Defense in depth: if a grant is ever added back, these triggers still stop a
-- browser-role write to a server-owned column. Definer functions run as the
-- table owner, so they pass.
create or replace function public.matchmaking_queue_lock_server_columns()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if current_user in ('anon', 'authenticated') then
    if tg_op = 'INSERT' then
      if new.rating is distinct from 1200
         or new.game_id is not null
         or new.joined_at is distinct from now() then
        raise exception 'protected-column' using errcode = '42501';
      end if;
    elsif tg_op = 'UPDATE' then
      if new.rating is distinct from old.rating
         or new.user_id is distinct from old.user_id
         or new.game_id is distinct from old.game_id
         or new.joined_at is distinct from old.joined_at then
        raise exception 'protected-column' using errcode = '42501';
      end if;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists matchmaking_queue_lock_server_columns on public.matchmaking_queue;
create trigger matchmaking_queue_lock_server_columns
  before insert or update on public.matchmaking_queue
  for each row execute function public.matchmaking_queue_lock_server_columns();

create or replace function public.game_invites_lock_server_columns()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if current_user in ('anon', 'authenticated') then
    if tg_op = 'INSERT' then
      if new.status is distinct from 'open'
         or new.guest_id is not null
         or new.game_id is not null
         or new.code is null then
        raise exception 'protected-column' using errcode = '42501';
      end if;
    elsif tg_op = 'UPDATE' then
      if new.host_id is distinct from old.host_id
         or new.guest_id is distinct from old.guest_id
         or new.code is distinct from old.code
         or new.status is distinct from old.status
         or new.game_id is distinct from old.game_id
         or new.created_at is distinct from old.created_at
         or new.expires_at is distinct from old.expires_at then
        raise exception 'protected-column' using errcode = '42501';
      end if;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists game_invites_lock_server_columns on public.game_invites;
create trigger game_invites_lock_server_columns
  before insert or update on public.game_invites
  for each row execute function public.game_invites_lock_server_columns();
