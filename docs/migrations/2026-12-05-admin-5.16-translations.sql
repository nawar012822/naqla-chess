-- 5.16 admin: language and translation management.
-- Additive: one table, three functions. Nothing existing is changed.
--
-- Status (2026-12-06): the functions write and read rows, but the site does not read the overrides
-- yet. The interface renders the compiled locale catalogs, so text saved here is staged for the
-- next build and does not change the live site. The runtime merge (fetch the active locale's
-- overrides once at startup, merge over the catalog, fall back to the catalog on any failure) is
-- scheduled for the next session, not built tonight.

create table if not exists public.translation_overrides (
  locale text not null check (locale in ('ar-EG', 'en')),
  key text not null check (key ~ '^[a-zA-Z0-9_.]{2,80}$'),
  value text not null check (length(value) between 1 and 600),
  updated_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (locale, key)
);

alter table public.translation_overrides enable row level security;

drop policy if exists translation_overrides_staff_read on public.translation_overrides;
create policy translation_overrides_staff_read on public.translation_overrides for select to authenticated
  using (public.can_manage_content());

revoke all on public.translation_overrides from anon, authenticated;
grant select on public.translation_overrides to authenticated;

-- What every visitor reads: the wording the owner has replaced.
create or replace function public.translation_overrides_public()
returns table (locale text, key text, value text)
language sql stable security definer set search_path = public as $$
  select o.locale, o.key, o.value from public.translation_overrides o;
$$;
revoke all on function public.translation_overrides_public() from public;
grant execute on function public.translation_overrides_public() to anon, authenticated;

create or replace function public.admin_translations_list()
returns table (locale text, key text, value text, updated_at timestamptz, updated_by_email text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.can_manage_content() then raise exception 'forbidden' using errcode = '42501'; end if;
  return query
    select o.locale, o.key, o.value, o.updated_at, u.email::text
    from public.translation_overrides o
    left join auth.users u on u.id = o.updated_by
    order by o.locale, o.key;
end $$;
revoke all on function public.admin_translations_list() from public;
grant execute on function public.admin_translations_list() to authenticated;

create or replace function public.admin_translation_save(p_locale text, p_key text, p_value text)
returns void
language plpgsql security definer set search_path = public as $$
declare v_value text := btrim(coalesce(p_value, ''));
begin
  if not public.can_manage_content() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_locale not in ('ar-EG', 'en') then raise exception 'unknown locale %', p_locale using errcode = '22023'; end if;
  if v_value = '' then raise exception 'the text is empty' using errcode = '22023'; end if;
  insert into public.translation_overrides (locale, key, value, updated_by)
  values (p_locale, btrim(p_key), v_value, auth.uid())
  on conflict (locale, key) do update
    set value = excluded.value, updated_by = auth.uid(), updated_at = now();
  insert into public.audit_log (actor_id, action, detail)
  values (auth.uid(), 'translation_changed', jsonb_build_object('locale', p_locale, 'key', btrim(p_key)));
end $$;
revoke all on function public.admin_translation_save(text, text, text) from public;
grant execute on function public.admin_translation_save(text, text, text) to authenticated;

create or replace function public.admin_translation_delete(p_locale text, p_key text)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.can_manage_content() then raise exception 'forbidden' using errcode = '42501'; end if;
  delete from public.translation_overrides where locale = p_locale and key = btrim(p_key);
  insert into public.audit_log (actor_id, action, detail)
  values (auth.uid(), 'translation_reset', jsonb_build_object('locale', p_locale, 'key', btrim(p_key)));
end $$;
revoke all on function public.admin_translation_delete(text, text) from public;
grant execute on function public.admin_translation_delete(text, text) to authenticated;
