-- 2026-12-06: service monitoring view for the owner (spec 5.16).
-- Additive: one table, one function. Nothing existing is changed.
--
-- Scope: the in-product view only. Alerting and external uptime belong to the security track,
-- so nothing here pings anything, schedules anything, or sends anything. It reads what the
-- database already knows at the moment an owner opens the page.
--
-- Every check is measured, not asserted:
--   database  - the call itself ran inside Postgres; the row counts and the clock come back with it
--   auth      - account count, sign-ins in the last day, and how old the newest sign-in is
--   storage   - the expected buckets exist, with object counts and bytes
--   app       - client errors recorded by the browser, newest first
--
-- The run is recorded so the page can show the last successful check and the last failure even
-- across sessions. Runs are pruned to the newest 200.
--
-- REVERSAL:
--   drop function if exists public.service_status(boolean);
--   drop table if exists public.service_health_runs;

create table if not exists public.service_health_runs (
  id bigserial primary key,
  ran_at timestamptz not null default now(),
  actor uuid references auth.users (id) on delete set null,
  database_status text not null,
  auth_status text not null,
  storage_status text not null,
  app_status text not null,
  detail jsonb not null default '{}'::jsonb
);

create index if not exists service_health_runs_ran_at_idx on public.service_health_runs (ran_at desc);

alter table public.service_health_runs enable row level security;
revoke all on public.service_health_runs from anon, authenticated;
-- No policy on purpose: the table is reachable only through service_status().

create or replace function public.service_status(p_record boolean default true)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_db jsonb; v_auth jsonb; v_storage jsonb; v_app jsonb;
  d_st text; a_st text; s_st text; p_st text;
  v_prev jsonb;
  v_run_at timestamptz := now();
begin
  if not public.has_role(array['owner', 'admin']) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  -- database: reaching this line already proves it answers.
  select jsonb_build_object(
    'server_time', to_jsonb(v_run_at),
    'profiles', (select count(*) from public.profiles),
    'games', (select count(*) from public.games),
    'open_reports', (select count(*) from public.reports where status = 'open'),
    'audit_rows', (select count(*) from public.audit_log)
  ) into v_db;
  d_st := 'ok';

  -- auth: the accounts table answers, and how recently anyone actually signed in.
  select jsonb_build_object(
    'accounts', (select count(*) from auth.users),
    'signed_in_24h', (select count(*) from auth.users where last_sign_in_at > now() - interval '24 hours'),
    'newest_sign_in', (select to_jsonb(max(last_sign_in_at)) from auth.users),
    'suspended', (select count(*) from public.profiles where status = 'suspended')
  ) into v_auth;
  a_st := case
    when (v_auth ->> 'newest_sign_in') is null then 'warn'
    when ((v_auth ->> 'newest_sign_in')::timestamptz) < now() - interval '7 days' then 'warn'
    else 'ok'
  end;

  -- storage: the buckets the app writes to, and what is in them.
  select jsonb_build_object(
    'buckets', (select count(*) from storage.buckets),
    'missing', coalesce((
      select jsonb_agg(want) from unnest(array['avatars', 'community']) want
      where not exists (select 1 from storage.buckets b where b.id = want)
    ), '[]'::jsonb),
    'objects', (select count(*) from storage.objects),
    'bytes', (select coalesce(sum((metadata ->> 'size')::bigint), 0) from storage.objects)
  ) into v_storage;
  s_st := case when jsonb_array_length(v_storage -> 'missing') > 0 then 'down' else 'ok' end;

  -- app: what the browser reported, which is the only honest source for "the page is breaking".
  select jsonb_build_object(
    'errors_24h', (select count(*) from public.client_errors where last_seen > now() - interval '24 hours'),
    'errors_total', (select count(*) from public.client_errors),
    'newest_error_at', (select to_jsonb(max(last_seen)) from public.client_errors),
    'newest_route', (select route from public.client_errors order by last_seen desc limit 1),
    'newest_message', (select left(message, 200) from public.client_errors order by last_seen desc limit 1)
  ) into v_app;
  p_st := case
    when (v_app ->> 'errors_24h')::int = 0 then 'ok'
    when (v_app ->> 'errors_24h')::int >= 10 then 'down'
    else 'warn'
  end;

  if coalesce(p_record, true) then
    insert into public.service_health_runs (ran_at, actor, database_status, auth_status, storage_status, app_status, detail)
    values (v_run_at, auth.uid(), d_st, a_st, s_st, p_st,
            jsonb_build_object('database', v_db, 'auth', v_auth, 'storage', v_storage, 'app', v_app));

    delete from public.service_health_runs
    where id not in (select id from public.service_health_runs order by ran_at desc limit 200);
  end if;

  select jsonb_build_object('ran_at', to_jsonb(max(ran_at)))
  into v_prev
  from public.service_health_runs
  where ran_at < v_run_at;

  return jsonb_build_object(
    'generated_at', v_run_at,
    'recorded', coalesce(p_record, true),
    'previous_run_at', v_prev -> 'ran_at',
    'checks', jsonb_build_array(
      jsonb_build_object('key', 'database', 'status', d_st, 'detail', v_db),
      jsonb_build_object('key', 'auth', 'status', a_st, 'detail', v_auth),
      jsonb_build_object('key', 'storage', 'status', s_st, 'detail', v_storage),
      jsonb_build_object('key', 'app', 'status', p_st, 'detail', v_app)
    ),
    'history', (
      select jsonb_object_agg(svc, jsonb_build_object('last_ok_at', ok_at, 'last_error_at', err_at))
      from (
        select 'database' as svc,
          (select max(ran_at) from public.service_health_runs where database_status = 'ok') as ok_at,
          (select max(ran_at) from public.service_health_runs where database_status <> 'ok') as err_at
        union all
        select 'auth',
          (select max(ran_at) from public.service_health_runs where auth_status = 'ok'),
          (select max(ran_at) from public.service_health_runs where auth_status <> 'ok')
        union all
        select 'storage',
          (select max(ran_at) from public.service_health_runs where storage_status = 'ok'),
          (select max(ran_at) from public.service_health_runs where storage_status <> 'ok')
        union all
        select 'app',
          (select max(ran_at) from public.service_health_runs where app_status = 'ok'),
          (select max(ran_at) from public.service_health_runs where app_status <> 'ok')
      ) h
    )
  );
end;
$$;

revoke all on function public.service_status(boolean) from public;
revoke all on function public.service_status(boolean) from anon;
grant execute on function public.service_status(boolean) to authenticated;
