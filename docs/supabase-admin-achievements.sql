-- The achievements administrator surface (spec 5.16, "إدارة المستخدمين").
--
-- The product grants achievements only from stored events. An administrator needs one more thing:
-- the ability to correct a record when a grant was wrong or a real event was lost. These three
-- functions are the whole surface. They are security definer, they check the role themselves, and
-- every change they make lands in audit_log with the actor, the target and the reason.
--
-- Nothing here deletes a row it did not create: a grant is an insert that does nothing when the
-- player already has the achievement, and a revoke removes exactly one (user, code) pair.

create or replace function public.admin_achievement_search(p_query text default null, p_limit integer default 20)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  needle text := nullif(trim(coalesce(p_query, '')), '');
  lim integer := greatest(1, least(coalesce(p_limit, 20), 50));
begin
  if not public.has_role(array['owner', 'admin']) then
    raise exception 'not-admin' using errcode = '42501';
  end if;

  return coalesce((
    select jsonb_agg(row_to_json(t) order by t.earned_count desc, t.display_name)
    from (
      select p.id,
             p.handle,
             p.display_name,
             (select count(*) from public.user_achievements a where a.user_id = p.id) as earned_count,
             (select max(a.earned_at) from public.user_achievements a where a.user_id = p.id) as last_earned_at
      from public.profiles p
      where p.handle is not null
        and (needle is null or p.handle ilike '%' || needle || '%' or coalesce(p.display_name, '') ilike '%' || needle || '%')
      order by p.handle
      limit lim
    ) t
  ), '[]'::jsonb);
end;
$function$;

create or replace function public.admin_achievement_grant(p_user uuid, p_code text, p_reason text default null)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  actor uuid := auth.uid();
  target_email text;
  target_handle text;
  known boolean;
  inserted integer := 0;
begin
  if not public.has_role(array['owner', 'admin']) then
    raise exception 'not-admin' using errcode = '42501';
  end if;
  if p_user is null then
    raise exception 'missing-user' using errcode = '22004';
  end if;

  select exists (select 1 from public.achievements where code = p_code) into known;
  if not known then
    raise exception 'unknown-achievement' using errcode = '22023';
  end if;

  select u.email, p.handle into target_email, target_handle
    from auth.users u left join public.profiles p on p.id = u.id
    where u.id = p_user;
  if target_email is null then
    return jsonb_build_object('ok', false, 'error', 'missing-user');
  end if;

  insert into public.user_achievements (user_id, code) values (p_user, p_code)
  on conflict (user_id, code) do nothing;
  get diagnostics inserted = row_count;

  insert into public.audit_log (actor_id, action, target_user, target_email, detail)
  values (actor, 'achievement_granted', p_user, target_email,
          jsonb_build_object('code', p_code, 'handle', target_handle, 'reason', coalesce(p_reason, ''), 'changed', inserted > 0));

  -- The player is told only when something actually changed, and the notice is best effort.
  if inserted > 0 then
    begin
      perform public.notify_internal(
        p_user,
        'achievement',
        jsonb_build_object('code', p_code),
        '/profile',
        'achievement:' || p_code || ':' || extract(epoch from now())::bigint::text
      );
    exception when others then null;
    end;
  end if;

  return jsonb_build_object('ok', true, 'changed', inserted > 0, 'code', p_code);
end;
$function$;

create or replace function public.admin_achievement_revoke(p_user uuid, p_code text, p_reason text default null)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  actor uuid := auth.uid();
  target_email text;
  target_handle text;
  removed integer := 0;
begin
  if not public.has_role(array['owner', 'admin']) then
    raise exception 'not-admin' using errcode = '42501';
  end if;
  if p_user is null then
    raise exception 'missing-user' using errcode = '22004';
  end if;

  select u.email, p.handle into target_email, target_handle
    from auth.users u left join public.profiles p on p.id = u.id
    where u.id = p_user;
  if target_email is null then
    return jsonb_build_object('ok', false, 'error', 'missing-user');
  end if;

  delete from public.user_achievements where user_id = p_user and code = p_code;
  get diagnostics removed = row_count;

  insert into public.audit_log (actor_id, action, target_user, target_email, detail)
  values (actor, 'achievement_revoked', p_user, target_email,
          jsonb_build_object('code', p_code, 'handle', target_handle, 'reason', coalesce(p_reason, ''), 'changed', removed > 0));

  return jsonb_build_object('ok', true, 'changed', removed > 0, 'code', p_code);
end;
$function$;

create or replace function public.admin_achievement_history(p_limit integer default 30)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  lim integer := greatest(1, least(coalesce(p_limit, 30), 100));
begin
  if not public.has_role(array['owner', 'admin']) then
    raise exception 'not-admin' using errcode = '42501';
  end if;

  return coalesce((
    select jsonb_agg(row_to_json(t) order by t.at desc)
    from (
      select l.created_at as at, l.action, l.target_email, l.detail ->> 'code' as code, l.detail ->> 'reason' as reason,
             l.detail ->> 'handle' as handle, coalesce((l.detail ->> 'changed')::boolean, false) as changed
      from public.audit_log l
      where l.action in ('achievement_granted', 'achievement_revoked')
      order by l.created_at desc
      limit lim
    ) t
  ), '[]'::jsonb);
end;
$function$;

grant execute on function public.admin_achievement_search(text, integer) to authenticated;
grant execute on function public.admin_achievement_grant(uuid, text, text) to authenticated;
grant execute on function public.admin_achievement_revoke(uuid, text, text) to authenticated;
grant execute on function public.admin_achievement_history(integer) to authenticated;

-- What one player holds, so the panel can show the grid in its current state.
create or replace function public.admin_achievement_of(p_user uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if not public.has_role(array['owner', 'admin']) then
    raise exception 'not-admin' using errcode = '42501';
  end if;

  return coalesce((
    select jsonb_agg(jsonb_build_object('code', a.code, 'earned_at', a.earned_at) order by a.earned_at desc)
    from public.user_achievements a
    where a.user_id = p_user
  ), '[]'::jsonb);
end;
$function$;

grant execute on function public.admin_achievement_of(uuid) to authenticated;
