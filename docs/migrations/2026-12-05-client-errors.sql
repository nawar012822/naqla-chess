-- NAQLA Chess: free browser error reporting (no third-party service).
--
-- Additive only: one new table and three new functions. Drops nothing, changes no existing row.
-- Safe to run more than once. Apply with the project owner's tooling (see docs/operations.md).
--
-- How it works: the app sends at most a few unhandled errors per visit to report_client_error().
-- The table has row level security on and NO policies, and no grants to the browser roles, so
-- nobody can read or write it directly. Staff read it through admin_client_errors().
-- The function stores no email, no user id, no query string and no IP address.

create table if not exists public.client_errors (
  id bigint generated always as identity primary key,
  first_seen timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  seen_count integer not null default 1,
  route text not null,
  message text not null,
  stack text,
  build text,
  user_agent text
);
alter table public.client_errors enable row level security;
revoke all on public.client_errors from anon, authenticated;
create index if not exists client_errors_last_seen_idx on public.client_errors (last_seen desc);

-- Called by the browser, signed in or not.
create or replace function public.report_client_error(p_message text, p_stack text, p_route text, p_build text, p_user_agent text)
returns void language plpgsql security definer set search_path = public as $$
declare
  msg text := left(coalesce(nullif(trim(p_message), ''), 'unknown error'), 500);
  rt text := left(coalesce(nullif(split_part(coalesce(p_route, '/'), '?', 1), ''), '/'), 200);
begin
  -- Flood brake: at most 30 new or repeated reports per minute for the whole site.
  if (select count(*) from public.client_errors where last_seen > now() - interval '1 minute') >= 30 then
    return;
  end if;
  -- The same error on the same page within an hour counts up instead of adding a row.
  update public.client_errors
     set seen_count = seen_count + 1, last_seen = now()
   where id = (select id from public.client_errors
                where message = msg and route = rt and last_seen > now() - interval '1 hour'
                order by last_seen desc limit 1);
  if not found then
    insert into public.client_errors (route, message, stack, build, user_agent)
    values (rt, msg, left(p_stack, 4000), left(p_build, 60), left(p_user_agent, 300));
  end if;
  -- Keep 30 days, and never more than 2000 rows.
  delete from public.client_errors where last_seen < now() - interval '30 days';
  delete from public.client_errors where id in (select id from public.client_errors order by last_seen desc offset 2000);
end;
$$;
revoke all on function public.report_client_error(text, text, text, text, text) from public;
grant execute on function public.report_client_error(text, text, text, text, text) to anon, authenticated;

-- Staff only: newest first.
create or replace function public.admin_client_errors(max_rows integer default 50)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.has_role(array['owner','admin']) then return '[]'::jsonb; end if;
  return coalesce((
    select jsonb_agg(to_jsonb(e) order by e.last_seen desc)
      from (select id, first_seen, last_seen, seen_count, route, message, stack, build, user_agent
              from public.client_errors order by last_seen desc limit greatest(1, least(coalesce(max_rows, 50), 200))) e
  ), '[]'::jsonb);
end;
$$;
revoke all on function public.admin_client_errors(integer) from public;
grant execute on function public.admin_client_errors(integer) to authenticated;

-- Staff only: clear the list once the problems are dealt with.
create or replace function public.admin_clear_client_errors()
returns integer language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if not public.has_role(array['owner','admin']) then return 0; end if;
  delete from public.client_errors where true;
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke all on function public.admin_clear_client_errors() from public;
grant execute on function public.admin_clear_client_errors() to authenticated;
