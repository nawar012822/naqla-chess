-- 5.16 admin: platform settings, alerting view, tournament-manager role.
-- Additive only: new table, new functions, wider role lists. Nothing is dropped
-- except the two check constraints it immediately re-creates with a superset.

-- ---------------------------------------------------------------------------
-- Platform settings: one row per switch, read by the shell and written by staff
-- ---------------------------------------------------------------------------
create table if not exists public.platform_settings (
  key text primary key check (key ~ '^[a-z0-9_.]{2,60}$'),
  value jsonb not null default '{}'::jsonb check (pg_column_size(value) <= 4096),
  note text,
  updated_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now()
);

alter table public.platform_settings enable row level security;

drop policy if exists platform_settings_staff_read on public.platform_settings;
create policy platform_settings_staff_read on public.platform_settings for select to authenticated
  using (public.has_role(array['owner', 'admin']));

revoke all on public.platform_settings from anon, authenticated;
grant select on public.platform_settings to authenticated;

-- What every visitor may read: the switches the interface honors.
create or replace function public.platform_settings_public()
returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_object_agg(s.key, s.value), '{}'::jsonb)
  from public.platform_settings s
  where s.key in ('maintenance_mode', 'maintenance_message', 'community_enabled',
                  'puzzles_enabled', 'academy_enabled', 'tournaments_enabled');
$$;
revoke all on function public.platform_settings_public() from public;
grant execute on function public.platform_settings_public() to anon, authenticated;

create or replace function public.admin_settings_list()
returns table (key text, value jsonb, note text, updated_at timestamptz, updated_by_email text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.has_role(array['owner', 'admin']) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
    select s.key, s.value, s.note, s.updated_at, u.email::text
    from public.platform_settings s
    left join auth.users u on u.id = s.updated_by
    order by s.key;
end $$;
revoke all on function public.admin_settings_list() from public;
grant execute on function public.admin_settings_list() to authenticated;

create or replace function public.admin_setting_save(p_key text, p_value jsonb, p_note text default null)
returns void
language plpgsql security definer set search_path = public as $$
declare v_key text := lower(btrim(coalesce(p_key, '')));
begin
  if not public.has_role(array['owner', 'admin']) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_key not in ('maintenance_mode', 'maintenance_message', 'community_enabled',
                   'puzzles_enabled', 'academy_enabled', 'tournaments_enabled') then
    raise exception 'unknown setting %', p_key using errcode = '22023';
  end if;
  insert into public.platform_settings (key, value, note, updated_by)
  values (v_key, coalesce(p_value, '{}'::jsonb), nullif(btrim(coalesce(p_note, '')), ''), auth.uid())
  on conflict (key) do update
    set value = excluded.value,
        note = coalesce(excluded.note, public.platform_settings.note),
        updated_by = auth.uid(),
        updated_at = now();
  insert into public.audit_log (actor_id, action, detail)
  values (auth.uid(), 'setting_changed', jsonb_build_object('key', v_key, 'value', coalesce(p_value, '{}'::jsonb)));
end $$;
revoke all on function public.admin_setting_save(text, jsonb, text) from public;
grant execute on function public.admin_setting_save(text, jsonb, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Alerting: a short list of things staff should look at, computed from data
-- ---------------------------------------------------------------------------
create or replace function public.admin_alerts()
returns table (code text, level text, total integer, detail text)
language plpgsql stable security definer set search_path = public as $$
declare
  v_open int;
  v_stale int;
  v_last_audit timestamptz;
  v_suspended int;
  v_muted int;
  v_maintenance boolean;
begin
  if not public.can_moderate() then raise exception 'forbidden' using errcode = '42501'; end if;

  select count(*)::int into v_open from public.reports where status in ('open', 'reviewing');
  select count(*)::int into v_stale from public.reports
    where status in ('open', 'reviewing') and created_at < now() - interval '48 hours';
  select max(created_at) into v_last_audit from public.audit_log;
  select count(*)::int into v_suspended from public.profiles where coalesce(status, 'active') = 'suspended';
  select count(*)::int into v_muted from public.profiles where chat_muted_until is not null and chat_muted_until > now();
  select coalesce((select (s.value)::text = 'true' from public.platform_settings s where s.key = 'maintenance_mode'), false)
    into v_maintenance;

  return query
  select 'maintenance'::text, 'warn'::text, 1, 'the site is in maintenance mode'::text where v_maintenance
  union all
  select 'open_reports', 'warn', v_open, 'reports waiting for a decision' where v_open > 0
  union all
  select 'stale_reports', 'warn', v_stale, 'reports older than 48 hours' where v_stale > 0
  union all
  select 'no_audit', 'info', 0,
         coalesce('last staff action ' || to_char(v_last_audit, 'YYYY-MM-DD HH24:MI'), 'no staff action recorded yet')
    where v_last_audit is null or v_last_audit < now() - interval '72 hours'
  union all
  select 'suspended', 'info', v_suspended, 'accounts suspended right now' where v_suspended > 0
  union all
  select 'muted', 'info', v_muted, 'accounts muted in chat right now' where v_muted > 0;
end $$;
revoke all on function public.admin_alerts() from public;
grant execute on function public.admin_alerts() to authenticated;

-- ---------------------------------------------------------------------------
-- Tournament manager role: the spec lists it, and the tournaments functions
-- already gate on can_organize_tournaments.
-- ---------------------------------------------------------------------------
create or replace function public.set_user_role(target_email text, new_role text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare found_id uuid; final_role text;
begin
  if not public.has_role(array['owner']) then
    raise exception 'only the owner can change roles' using errcode = '42501';
  end if;
  if new_role not in ('owner', 'admin', 'moderator', 'content', 'tournament', 'coach', 'user') then
    raise exception 'unknown role: %', new_role using errcode = '22023';
  end if;
  select id into found_id from auth.users where lower(email) = lower(target_email) limit 1;
  if found_id is null then
    raise exception 'no account with that email' using errcode = 'P0002';
  end if;
  if found_id = auth.uid() and new_role <> 'owner' then
    raise exception 'an owner cannot demote themselves' using errcode = '42501';
  end if;
  if new_role = 'user' then
    delete from public.user_roles where user_id = found_id;
    final_role := 'user';
  else
    insert into public.user_roles (user_id, role, granted_by) values (found_id, new_role, auth.uid())
      on conflict (user_id) do update set role = excluded.role, granted_by = excluded.granted_by, granted_at = now();
    final_role := new_role;
  end if;
  insert into public.audit_log (actor_id, action, target_user, target_email, detail)
  values (auth.uid(), 'role_changed', found_id, lower(target_email), jsonb_build_object('role', final_role));
  return jsonb_build_object('email', lower(target_email), 'role', final_role);
end $$;

create or replace function public.can_organize_tournaments()
returns boolean
language sql stable security definer set search_path = public as $$
  select public.has_role(array['owner', 'admin', 'tournament']);
$$;

create or replace function public.my_capabilities()
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare roles text[];
begin
  select coalesce(array_agg(role), '{}') into roles from public.user_roles where user_id = auth.uid();
  return jsonb_build_object(
    'roles', to_jsonb(roles),
    'is_owner', public.has_role(array['owner']),
    'is_admin', public.has_role(array['owner','admin']),
    'can_moderate', public.can_moderate(),
    'can_manage_content', public.can_manage_content(),
    'can_organize', public.can_organize_tournaments()
  );
end $$;
