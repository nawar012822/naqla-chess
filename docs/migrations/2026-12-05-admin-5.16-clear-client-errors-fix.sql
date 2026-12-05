-- 5.16 admin: admin_clear_client_errors failed in production with "DELETE requires a WHERE clause"
-- (the project's safe-update guard). Same behaviour, explicit WHERE. Replaces one function only.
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
