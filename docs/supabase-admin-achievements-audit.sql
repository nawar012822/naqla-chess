-- An audit row has to survive the deletion of the staff account that wrote it.
--
-- audit_log.actor_id is a foreign key to auth.users with ON DELETE SET NULL, so removing a staff
-- account quietly erased who did what. The achievements functions now record the actor's id, email
-- and handle in the detail as well; the column stays for joins, and the detail keeps the name after
-- the account is gone.
--
-- Additive: it only replaces two functions. Nothing is rewritten in existing rows, and nothing is
-- removed from the payload.

create or replace function public.admin_achievement_grant(p_user uuid, p_code text, p_reason text default null)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  actor uuid := auth.uid();
  actor_email text;
  actor_handle text;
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

  -- The actor's name is copied in, because the account may not exist tomorrow.
  select u.email, p.handle into actor_email, actor_handle
    from auth.users u left join public.profiles p on p.id = u.id
    where u.id = actor;

  insert into public.user_achievements (user_id, code) values (p_user, p_code)
  on conflict (user_id, code) do nothing;
  get diagnostics inserted = row_count;

  insert into public.audit_log (actor_id, action, target_user, target_email, detail)
  values (actor, 'achievement_granted', p_user, target_email,
          jsonb_build_object(
            'code', p_code,
            'handle', target_handle,
            'reason', coalesce(p_reason, ''),
            'changed', inserted > 0,
            'actor_id', actor,
            'actor_email', actor_email,
            'actor_handle', actor_handle));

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
  actor_email text;
  actor_handle text;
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

  select u.email, p.handle into actor_email, actor_handle
    from auth.users u left join public.profiles p on p.id = u.id
    where u.id = actor;

  delete from public.user_achievements where user_id = p_user and code = p_code;
  get diagnostics removed = row_count;

  insert into public.audit_log (actor_id, action, target_user, target_email, detail)
  values (actor, 'achievement_revoked', p_user, target_email,
          jsonb_build_object(
            'code', p_code,
            'handle', target_handle,
            'reason', coalesce(p_reason, ''),
            'changed', removed > 0,
            'actor_id', actor,
            'actor_email', actor_email,
            'actor_handle', actor_handle));

  return jsonb_build_object('ok', true, 'changed', removed > 0, 'code', p_code);
end;
$function$;

-- The history reads the actor out of the detail, so the panel can name who did it.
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
      select l.created_at as at, l.action, l.target_email,
             l.detail ->> 'code' as code, l.detail ->> 'reason' as reason,
             l.detail ->> 'handle' as handle,
             coalesce(l.detail ->> 'actor_email', l.detail ->> 'actor_handle') as actor,
             coalesce((l.detail ->> 'changed')::boolean, false) as changed
      from public.audit_log l
      where l.action in ('achievement_granted', 'achievement_revoked')
      order by l.created_at desc
      limit lim
    ) t
  ), '[]'::jsonb);
end;
$function$;

grant execute on function public.admin_achievement_grant(uuid, text, text) to authenticated;
grant execute on function public.admin_achievement_revoke(uuid, text, text) to authenticated;
grant execute on function public.admin_achievement_history(integer) to authenticated;

-- The avatar removal from the same surface had the same weakness, so it copies the actor in too.
create or replace function public.admin_remove_avatar(p_user uuid, p_reason text default null)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  actor uuid := auth.uid();
  actor_email text;
  actor_handle text;
  target_email text;
  files text[];
begin
  if not public.has_role(array['owner', 'admin', 'moderator']) then
    raise exception 'not-moderator' using errcode = '42501';
  end if;
  if p_user is null then
    raise exception 'missing-user' using errcode = '22004';
  end if;

  select email into target_email from auth.users where id = p_user;
  if target_email is null then
    return jsonb_build_object('ok', false, 'error', 'missing-user');
  end if;

  select u.email, p.handle into actor_email, actor_handle
    from auth.users u left join public.profiles p on p.id = u.id
    where u.id = actor;

  select coalesce(array_agg(name), '{}') into files
    from storage.objects
    where bucket_id = 'avatars' and (storage.foldername(name))[1] = p_user::text;

  update public.profiles set avatar_url = null where id = p_user;

  insert into public.audit_log (actor_id, action, target_user, target_email, detail)
  values (actor, 'avatar_removed', p_user, target_email,
          jsonb_build_object(
            'reason', coalesce(p_reason, ''),
            'actor_id', actor,
            'actor_email', actor_email,
            'actor_handle', actor_handle));

  begin
    insert into public.notifications (user_id, kind, category, params, link, dedupe_key)
    values (
      p_user,
      'moderation_hide',
      'moderation',
      jsonb_build_object('reason', coalesce(p_reason, '')),
      '/profile',
      'avatar_removed:' || extract(epoch from now())::bigint::text
    );
  exception when others then null;
  end;

  return jsonb_build_object('ok', true, 'files', files);
end;
$function$;
