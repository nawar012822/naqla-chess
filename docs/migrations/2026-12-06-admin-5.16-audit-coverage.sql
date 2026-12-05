-- 5.16 admin audit coverage. Additive: replaces one function and adds one trigger.
-- 1) admin_clear_client_errors wrote no audit row. It now records who cleared how many rows.
-- 2) Any audit row written with an actor id also keeps the actor's email in detail, so a deleted
--    account no longer erases who did it (older admin functions did not do this themselves).

create or replace function public.admin_clear_client_errors()
returns integer language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if not public.has_role(array['owner','admin']) then return 0; end if;
  delete from public.client_errors where true;
  get diagnostics n = row_count;
  insert into public.audit_log (actor_id, action, detail)
  values (auth.uid(), 'client_errors_cleared', jsonb_build_object('rows', n));
  return n;
end;
$$;
revoke all on function public.admin_clear_client_errors() from public;
grant execute on function public.admin_clear_client_errors() to authenticated;

create or replace function public.audit_keep_actor()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.actor_id is not null and coalesce(new.detail ->> 'actor_email', '') = '' then
    new.detail := coalesce(new.detail, '{}'::jsonb) || jsonb_build_object(
      'actor_id', new.actor_id,
      'actor_email', (select u.email from auth.users u where u.id = new.actor_id));
  end if;
  return new;
end;
$$;
drop trigger if exists audit_keep_actor on public.audit_log;
create trigger audit_keep_actor before insert on public.audit_log
  for each row execute function public.audit_keep_actor();
