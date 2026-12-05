-- NAQLA Chess: spec 5.16 admin dashboard (content management, reports queue,
-- announcements, audit trail, richer stats, capabilities).
--
-- Additive only: this file creates new tables and replaces functions; it drops no
-- table, column or row of real data. Safe to run more than once.
--
-- Permission model (checked here, in the database, never in the browser):
--   owner     everything, including granting roles
--   admin     everything except granting roles
--   content   lesson/puzzle publishing and announcements
--   moderator community moderation: reports queue, hiding content, suspending accounts
--   coach     no admin rights
--   user      no admin rights
--
-- Every mutating function below is SECURITY DEFINER, checks the caller's role with
-- has_role(), and writes an audit_log row. Tables grant nothing to the browser
-- except the narrow reads the policies allow.

-- ---------------------------------------------------------------------------
-- capabilities
-- ---------------------------------------------------------------------------
create or replace function public.can_manage_content()
returns boolean language sql stable security definer set search_path = public as $$
  select public.has_role(array['owner','admin','content']);
$$;
revoke all on function public.can_manage_content() from public;
grant execute on function public.can_manage_content() to authenticated;

create or replace function public.my_capabilities()
returns jsonb language plpgsql stable security definer set search_path = public as $$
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
revoke all on function public.my_capabilities() from public;
grant execute on function public.my_capabilities() to authenticated;

-- the new content role must be grantable, and still only by the owner
create or replace function public.set_user_role(target_email text, new_role text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare found_id uuid; final_role text;
begin
  if not public.has_role(array['owner']) then
    raise exception 'only the owner can change roles' using errcode = '42501';
  end if;
  if new_role not in ('owner','admin','moderator','content','coach','user') then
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
    values (auth.uid(), 'role.set', found_id, lower(target_email), jsonb_build_object('role', final_role));
  return jsonb_build_object('user_id', found_id, 'role', final_role);
end $$;
revoke all on function public.set_user_role(text, text) from public;
grant execute on function public.set_user_role(text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- reports: filed by any signed-in player, read and resolved by moderators
-- ---------------------------------------------------------------------------
create table if not exists public.reports (
  id bigint generated always as identity primary key,
  reporter_id uuid references auth.users (id) on delete set null,
  reporter_email text,
  target_kind text not null check (target_kind in ('game','review','profile','post','comment','message','general')),
  target_id uuid,
  target_label text,
  reason text not null check (reason in ('abuse','cheating','spam','privacy','content','other')),
  details text,
  status text not null default 'open' check (status in ('open','reviewing','resolved','dismissed')),
  resolution_note text,
  handled_by uuid references auth.users (id) on delete set null,
  handled_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists reports_status_created_idx on public.reports (status, created_at desc);
create index if not exists reports_reporter_created_idx on public.reports (reporter_id, created_at desc);

alter table public.reports enable row level security;

-- moderators and above may read the queue directly; nobody may write without a function
drop policy if exists reports_staff_read on public.reports;
create policy reports_staff_read on public.reports for select to authenticated
  using (public.can_moderate());

revoke all on public.reports from anon, authenticated;
grant select on public.reports to authenticated;

create or replace function public.submit_report(
  p_target_kind text, p_target_id uuid, p_target_label text, p_reason text, p_details text
) returns bigint language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); mail text; recent integer; new_id bigint;
begin
  if me is null then raise exception 'sign in required' using errcode = '42501'; end if;
  if public.is_suspended(me) then raise exception 'suspended' using errcode = '42501'; end if;
  if p_target_kind not in ('game','review','profile','post','comment','message','general') then
    raise exception 'unknown target kind' using errcode = '22023';
  end if;
  if p_reason not in ('abuse','cheating','spam','privacy','content','other') then
    raise exception 'unknown reason' using errcode = '22023';
  end if;
  if coalesce(btrim(p_details), '') = '' then
    raise exception 'details required' using errcode = '22023';
  end if;
  if length(p_details) > 2000 then raise exception 'details too long' using errcode = '22023'; end if;
  if length(coalesce(p_target_label, '')) > 200 then raise exception 'label too long' using errcode = '22023'; end if;
  select count(*) into recent from public.reports where reporter_id = me and created_at > now() - interval '1 hour';
  if recent >= 5 then raise exception 'too many reports' using errcode = '54000'; end if;
  select email into mail from auth.users where id = me;
  insert into public.reports (reporter_id, reporter_email, target_kind, target_id, target_label, reason, details)
    values (me, mail, p_target_kind, p_target_id, nullif(btrim(coalesce(p_target_label, '')), ''), p_reason, btrim(p_details))
    returning id into new_id;
  return new_id;
end $$;
revoke all on function public.submit_report(text, uuid, text, text, text) from public;
grant execute on function public.submit_report(text, uuid, text, text, text) to authenticated;

create or replace function public.reports_list(p_status text default 'open', p_limit integer default 50)
returns table (
  id bigint, target_kind text, target_id uuid, target_label text, reason text, details text,
  status text, created_at timestamptz, reporter_email text, resolution_note text, handled_at timestamptz
) language plpgsql stable security definer set search_path = public as $$
begin
  if not public.can_moderate() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_status not in ('open','reviewing','resolved','dismissed','all') then
    raise exception 'unknown status %', p_status using errcode = '22023';
  end if;
  return query
    select r.id, r.target_kind, r.target_id, r.target_label, r.reason, r.details,
           r.status, r.created_at, r.reporter_email, r.resolution_note, r.handled_at
    from public.reports r
    where p_status = 'all' or r.status = p_status
    order by r.created_at desc
    limit greatest(1, least(coalesce(p_limit, 50), 200));
end $$;
revoke all on function public.reports_list(text, integer) from public;
grant execute on function public.reports_list(text, integer) to authenticated;

create or replace function public.report_set_status(p_id bigint, p_status text, p_note text default null)
returns void language plpgsql security definer set search_path = public as $$
declare row public.reports;
begin
  if not public.can_moderate() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_status not in ('open','reviewing','resolved','dismissed') then
    raise exception 'unknown status %', p_status using errcode = '22023';
  end if;
  if p_status in ('resolved','dismissed') and coalesce(btrim(p_note), '') = '' then
    raise exception 'a closing note is required' using errcode = '22023';
  end if;
  select * into row from public.reports where reports.id = p_id;
  if row.id is null then raise exception 'not found' using errcode = 'P0002'; end if;
  update public.reports set
    status = p_status,
    resolution_note = case when p_status in ('resolved','dismissed') then btrim(p_note) else resolution_note end,
    handled_by = case when p_status in ('resolved','dismissed') then auth.uid() else handled_by end,
    handled_at = case when p_status in ('resolved','dismissed') then now() else handled_at end
  where reports.id = p_id;
  insert into public.audit_log (actor_id, action, target_email, detail)
    values (auth.uid(), 'report.' || p_status, row.reporter_email,
            jsonb_build_object('report_id', p_id, 'target_kind', row.target_kind, 'reason', row.reason, 'note', p_note));
end $$;
revoke all on function public.report_set_status(bigint, text, text) from public;
grant execute on function public.report_set_status(bigint, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- announcements: written in the admin panel, shown at the top of the site
-- ---------------------------------------------------------------------------
create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 120),
  body text not null check (char_length(body) between 1 and 600),
  level text not null default 'info' check (level in ('info','warning','success')),
  active boolean not null default true,
  pinned boolean not null default false,
  starts_at timestamptz,
  ends_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists announcements_live_idx on public.announcements (active, pinned desc, created_at desc);

drop trigger if exists announcements_touch_updated_at on public.announcements;
create trigger announcements_touch_updated_at
  before update on public.announcements
  for each row execute function public.touch_updated_at();

alter table public.announcements enable row level security;

-- anyone may read an announcement that is on and inside its window; staff read the rest through a function
drop policy if exists announcements_public_read on public.announcements;
create policy announcements_public_read on public.announcements for select to anon, authenticated
  using (
    active
    and (starts_at is null or starts_at <= now())
    and (ends_at is null or ends_at > now())
  );

drop policy if exists announcements_staff_read on public.announcements;
create policy announcements_staff_read on public.announcements for select to authenticated
  using (public.can_manage_content());

revoke all on public.announcements from anon, authenticated;
grant select (id, title, body, level, pinned, created_at) on public.announcements to anon, authenticated;
grant select on public.announcements to authenticated;

create or replace function public.announcement_list()
returns table (
  id uuid, title text, body text, level text, active boolean, pinned boolean,
  starts_at timestamptz, ends_at timestamptz, created_at timestamptz, author_email text
) language plpgsql stable security definer set search_path = public as $$
begin
  if not public.can_manage_content() then raise exception 'forbidden' using errcode = '42501'; end if;
  return query
    select a.id, a.title, a.body, a.level, a.active, a.pinned, a.starts_at, a.ends_at, a.created_at,
           (select u.email::text from auth.users u where u.id = a.created_by)
    from public.announcements a
    order by a.active desc, a.pinned desc, a.created_at desc
    limit 100;
end $$;
revoke all on function public.announcement_list() from public;
grant execute on function public.announcement_list() to authenticated;

create or replace function public.announcement_save(
  p_id uuid, p_title text, p_body text, p_level text, p_active boolean, p_pinned boolean,
  p_starts_at timestamptz default null, p_ends_at timestamptz default null
) returns uuid language plpgsql security definer set search_path = public as $$
declare saved uuid; action text;
begin
  if not public.can_manage_content() then raise exception 'forbidden' using errcode = '42501'; end if;
  if coalesce(btrim(p_title), '') = '' or char_length(btrim(p_title)) > 120 then
    raise exception 'title must be 1-120 characters' using errcode = '22023';
  end if;
  if coalesce(btrim(p_body), '') = '' or char_length(btrim(p_body)) > 600 then
    raise exception 'body must be 1-600 characters' using errcode = '22023';
  end if;
  if p_level not in ('info','warning','success') then
    raise exception 'unknown level %', p_level using errcode = '22023';
  end if;
  if p_starts_at is not null and p_ends_at is not null and p_ends_at <= p_starts_at then
    raise exception 'end must be after start' using errcode = '22023';
  end if;
  if p_id is null then
    insert into public.announcements (title, body, level, active, pinned, starts_at, ends_at, created_by)
      values (btrim(p_title), btrim(p_body), p_level, coalesce(p_active, true), coalesce(p_pinned, false), p_starts_at, p_ends_at, auth.uid())
      returning id into saved;
    action := 'announcement.created';
  else
    update public.announcements set
      title = btrim(p_title), body = btrim(p_body), level = p_level,
      active = coalesce(p_active, active), pinned = coalesce(p_pinned, pinned),
      starts_at = p_starts_at, ends_at = p_ends_at
      where announcements.id = p_id
      returning id into saved;
    if saved is null then raise exception 'not found' using errcode = 'P0002'; end if;
    action := 'announcement.updated';
  end if;
  insert into public.audit_log (actor_id, action, detail)
    values (auth.uid(), action, jsonb_build_object('announcement_id', saved, 'title', btrim(p_title), 'active', p_active));
  return saved;
end $$;
revoke all on function public.announcement_save(uuid, text, text, text, boolean, boolean, timestamptz, timestamptz) from public;
grant execute on function public.announcement_save(uuid, text, text, text, boolean, boolean, timestamptz, timestamptz) to authenticated;

create or replace function public.announcement_delete(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare removed public.announcements;
begin
  if not public.has_role(array['owner','admin']) then raise exception 'forbidden' using errcode = '42501'; end if;
  delete from public.announcements where announcements.id = p_id returning * into removed;
  if removed.id is null then raise exception 'not found' using errcode = 'P0002'; end if;
  insert into public.audit_log (actor_id, action, detail)
    values (auth.uid(), 'announcement.deleted', jsonb_build_object('announcement_id', p_id, 'title', removed.title));
end $$;
revoke all on function public.announcement_delete(uuid) from public;
grant execute on function public.announcement_delete(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- content overrides: publish/unpublish and order for lessons and puzzles
-- The catalogs themselves stay in the repository; this table only records what
-- staff changed, so a lesson can be hidden without a deploy.
-- ---------------------------------------------------------------------------
create table if not exists public.content_overrides (
  kind text not null check (kind in ('lesson','puzzle')),
  key text not null,
  hidden boolean not null default false,
  sort_order integer,
  note text,
  updated_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (kind, key)
);

alter table public.content_overrides enable row level security;

drop policy if exists content_overrides_staff_read on public.content_overrides;
create policy content_overrides_staff_read on public.content_overrides for select to authenticated
  using (public.can_manage_content());

revoke all on public.content_overrides from anon, authenticated;
grant select on public.content_overrides to authenticated;

create or replace function public.content_overrides_public(p_kind text)
returns table (key text, hidden boolean, sort_order integer)
language plpgsql stable security definer set search_path = public as $$
begin
  if p_kind not in ('lesson','puzzle') then raise exception 'unknown kind %', p_kind using errcode = '22023'; end if;
  return query select o.key, o.hidden, o.sort_order from public.content_overrides o where o.kind = p_kind;
end $$;
revoke all on function public.content_overrides_public(text) from public;
grant execute on function public.content_overrides_public(text) to anon, authenticated;

create or replace function public.content_override_set(
  p_kind text, p_key text, p_hidden boolean, p_sort_order integer default null, p_note text default null
) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.can_manage_content() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_kind not in ('lesson','puzzle') then raise exception 'unknown kind %', p_kind using errcode = '22023'; end if;
  if coalesce(btrim(p_key), '') = '' or length(p_key) > 120 then
    raise exception 'bad key' using errcode = '22023';
  end if;
  insert into public.content_overrides (kind, key, hidden, sort_order, note, updated_by)
    values (p_kind, btrim(p_key), coalesce(p_hidden, false), p_sort_order, p_note, auth.uid())
    on conflict (kind, key) do update
      set hidden = excluded.hidden, sort_order = excluded.sort_order, note = excluded.note,
          updated_by = excluded.updated_by, updated_at = now();
  insert into public.audit_log (actor_id, action, detail)
    values (auth.uid(), case when coalesce(p_hidden, false) then 'content.unpublished' else 'content.published' end,
            jsonb_build_object('kind', p_kind, 'key', btrim(p_key), 'sort_order', p_sort_order, 'note', p_note));
end $$;
revoke all on function public.content_override_set(text, text, boolean, integer, text) from public;
grant execute on function public.content_override_set(text, text, boolean, integer, text) to authenticated;

-- ---------------------------------------------------------------------------
-- audit trail for staff: readable with actor e-mail, paged by id
-- ---------------------------------------------------------------------------
create or replace function public.audit_list(p_limit integer default 50, p_before_id bigint default null)
returns table (
  id bigint, action text, target_email text, actor_email text, detail jsonb, created_at timestamptz
) language plpgsql stable security definer set search_path = public as $$
begin
  if not public.can_moderate() then raise exception 'forbidden' using errcode = '42501'; end if;
  return query
    select l.id, l.action, l.target_email,
           (select u.email::text from auth.users u where u.id = l.actor_id),
           l.detail, l.created_at
    from public.audit_log l
    where p_before_id is null or l.id < p_before_id
    order by l.id desc
    limit greatest(1, least(coalesce(p_limit, 50), 200));
end $$;
revoke all on function public.audit_list(integer, bigint) from public;
grant execute on function public.audit_list(integer, bigint) to authenticated;

-- ---------------------------------------------------------------------------
-- stats and a small, honest health check
-- ---------------------------------------------------------------------------
create or replace function public.admin_stats()
returns jsonb language plpgsql security definer set search_path = public as $$
declare result jsonb;
begin
  if not public.has_role(array['owner','admin']) then return null; end if;
  select jsonb_build_object(
    'profiles', (select count(*) from public.profiles),
    'games', (select count(*) from public.games),
    'reviews', (select count(*) from public.reviews),
    'admins', (select count(*) from public.user_roles where role in ('owner','admin')),
    'open_reports', (select count(*) from public.reports where status = 'open'),
    'suspended', (select count(*) from public.profiles where status = 'suspended'),
    'new_profiles_7d', (select count(*) from public.profiles where created_at > now() - interval '7 days'),
    'games_7d', (select count(*) from public.games where created_at > now() - interval '7 days'),
    'announcements_active', (select count(*) from public.announcements where active),
    'staff', (select coalesce(jsonb_object_agg(role, n), '{}'::jsonb) from (select role, count(*) n from public.user_roles group by role) s),
    'last_audit_at', (select max(created_at) from public.audit_log),
    'you', auth.uid()
  ) into result;
  return result;
end $$;
revoke all on function public.admin_stats() from public;
grant execute on function public.admin_stats() to authenticated;

create or replace function public.service_health()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.can_moderate() then raise exception 'forbidden' using errcode = '42501'; end if;
  return jsonb_build_object(
    'db_time', now(),
    'profiles', (select count(*) from public.profiles),
    'games', (select count(*) from public.games),
    'open_reports', (select count(*) from public.reports where status = 'open'),
    'last_audit_at', (select max(created_at) from public.audit_log),
    'suspended', (select count(*) from public.profiles where status = 'suspended')
  );
end $$;
revoke all on function public.service_health() from public;
grant execute on function public.service_health() to authenticated;

-- ---------------------------------------------------------------------------
-- sanity checks
-- ---------------------------------------------------------------------------
-- select tablename, rowsecurity from pg_tables where schemaname = 'public' order by 1;
-- select tablename, policyname, cmd from pg_policies where schemaname = 'public' order by 1, 2;

-- The banner must never show a hidden announcement to staff who can read the whole table,
-- so the live list is its own function for everybody.
create or replace function public.announcements_live()
returns table (id uuid, title text, body text, level text, pinned boolean, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select a.id, a.title, a.body, a.level, a.pinned, a.created_at
  from public.announcements a
  where a.active
    and (a.starts_at is null or a.starts_at <= now())
    and (a.ends_at is null or a.ends_at > now())
  order by a.pinned desc, a.created_at desc
  limit 3;
$$;
revoke all on function public.announcements_live() from public;
grant execute on function public.announcements_live() to anon, authenticated;

-- Member list with a search, the last sign-in and the suspension end, still staff-only.
drop function if exists public.owner_user_list();
create or replace function public.owner_user_list(p_search text default null, p_limit integer default 100)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not public.has_role(array['owner','admin']) then raise exception 'staff only' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_agg(row_to_json(t))
    from (
      select u.id, u.email::text as email, coalesce(r.role, 'user') as role, coalesce(p.status, 'active') as status,
             (select count(*) from public.games g where g.owner_id = u.id) as games,
             u.created_at, u.last_sign_in_at, p.suspended_until
      from auth.users u
      left join public.user_roles r on r.user_id = u.id
      left join public.profiles p on p.id = u.id
      where p_search is null or u.email ilike '%' || p_search || '%'
      order by u.created_at desc
      limit greatest(1, least(coalesce(p_limit, 100), 500))
    ) t
  ), '[]'::jsonb);
end $$;
revoke all on function public.owner_user_list(text, integer) from public;
grant execute on function public.owner_user_list(text, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- Community moderation (owner request, 6:46 PM): the admin queue needs to see and
-- remove posts and comments, and restore them if a call was wrong. Chat messages
-- come through mod_content_list (community track); posts and comments live here.
-- ---------------------------------------------------------------------------
create or replace function public.admin_community_list(p_limit integer default 40)
returns table (kind text, id uuid, author_email text, label text, created_at timestamptz, hidden boolean, reason text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.can_moderate() then raise exception 'forbidden' using errcode = '42501'; end if;
  return query
    select * from (
      select 'post'::text as kind, p.id, u.email::text as author_email, left(p.body, 160) as label,
             p.created_at, p.hidden, p.hidden_reason as reason
      from public.posts p left join auth.users u on u.id = p.author_id
      union all
      select 'comment'::text, c.id, u.email::text, left(c.body, 160), c.created_at, c.hidden, c.hidden_reason
      from public.post_comments c left join auth.users u on u.id = c.author_id
    ) rows
    order by rows.created_at desc
    limit greatest(1, least(coalesce(p_limit, 40), 200));
end $$;
revoke all on function public.admin_community_list(integer) from public;
grant execute on function public.admin_community_list(integer) to authenticated;

create or replace function public.mod_set_community_hidden(p_kind text, p_id uuid, p_hidden boolean, p_note text default null)
returns void language plpgsql security definer set search_path = public as $$
declare author uuid; mail text;
begin
  if not public.can_moderate() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_kind = 'post' then
    update public.posts set hidden = p_hidden,
      hidden_reason = case when p_hidden then coalesce(nullif(btrim(coalesce(p_note, '')), ''), 'moderation') else null end
      where posts.id = p_id returning author_id into author;
  elsif p_kind = 'comment' then
    update public.post_comments set hidden = p_hidden,
      hidden_reason = case when p_hidden then coalesce(nullif(btrim(coalesce(p_note, '')), ''), 'moderation') else null end
      where post_comments.id = p_id returning author_id into author;
  else
    raise exception 'unknown kind %', p_kind using errcode = '22023';
  end if;
  if author is null then raise exception 'not found' using errcode = 'P0002'; end if;
  select u.email into mail from auth.users u where u.id = author;
  insert into public.audit_log (actor_id, action, target_user, target_email, detail)
    values (auth.uid(), case when p_hidden then 'community_content_hidden' else 'community_content_restored' end,
            author, mail, jsonb_build_object('kind', p_kind, 'id', p_id, 'note', p_note));
end $$;
revoke all on function public.mod_set_community_hidden(text, uuid, boolean, text) from public;
grant execute on function public.mod_set_community_hidden(text, uuid, boolean, text) to authenticated;

-- notifications.kind was missing the moderation kinds that mod_mute_user and
-- mod_warn_user insert, so those calls failed with a check-constraint error.
-- Additive: the list is the old one plus the new kinds.
alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind = any (array[
  'friend_request','friend_accepted','challenge','message',
  'tournament_started','tournament_reminder','tournament_result',
  'learning_reminder','lesson_unlocked','achievement',
  'moderation_action','appeal_result','welcome','announcement',
  'moderation_mute','moderation_warning','moderation_ban','moderation_hide']::text[]));

-- Read side for the admin panel: who is muted right now.
create or replace function public.admin_muted_users(p_limit int default 50)
returns table(email text, muted_until timestamptz)
language plpgsql stable security definer set search_path to 'public' as $$
begin
  if not public.can_moderate() then raise exception 'forbidden' using errcode='42501'; end if;
  return query
    select u.email::text, p.chat_muted_until
    from public.profiles p join auth.users u on u.id = p.id
    where p.chat_muted_until is not null and p.chat_muted_until > now()
    order by p.chat_muted_until desc
    limit greatest(1, least(coalesce(p_limit,50), 200));
end $$;
grant execute on function public.admin_muted_users(int) to authenticated;
