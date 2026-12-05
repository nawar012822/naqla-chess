-- 5.16 admin: the reported-accounts view the spec asks for, in one read.
-- Additive: one function.

create or replace function public.admin_reported_accounts(p_limit int default 20)
returns table (user_id uuid, email text, open_count int, total int, last_at timestamptz, reasons text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.can_moderate() then raise exception 'forbidden' using errcode = '42501'; end if;
  return query
    select r.target_id,
           u.email::text,
           count(*) filter (where r.status in ('open', 'reviewing'))::int,
           count(*)::int,
           max(r.created_at),
           string_agg(distinct r.reason, ', ')::text
    from public.reports r
    left join auth.users u on u.id = r.target_id
    where r.target_kind = 'profile' and r.target_id is not null
    group by r.target_id, u.email
    order by count(*) filter (where r.status in ('open', 'reviewing')) desc, max(r.created_at) desc
    limit greatest(1, least(coalesce(p_limit, 20), 100));
end $$;
revoke all on function public.admin_reported_accounts(int) from public;
grant execute on function public.admin_reported_accounts(int) to authenticated;
