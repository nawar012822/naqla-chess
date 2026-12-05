-- NAQLA Chess: accounts batch 3 - profile, privacy, achievements, account deletion.
--
-- Additive and idempotent: it only adds columns, tables, functions and policies that are not
-- there yet, and it never drops or rewrites existing data. Safe to run twice.
--
-- Run with the Supabase SQL editor, or through the Management API
-- (POST /v1/projects/<ref>/database/query). The browser only ever holds the publishable key;
-- every write below is either a row-level-security policy for the owner or a security-definer
-- function that checks auth.uid() itself.

-- ---------------------------------------------------------------------------
-- profiles: public handle, bio, avatar, privacy switches
-- ---------------------------------------------------------------------------
alter table public.profiles
  add column if not exists handle text,
  add column if not exists bio text,
  add column if not exists avatar_url text,
  add column if not exists privacy jsonb not null default '{}'::jsonb;

-- Handles are how a public profile is addressed: lowercase letters, digits and underscore.
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'profiles_handle_format') then
    alter table public.profiles add constraint profiles_handle_format
      check (handle is null or handle ~ '^[a-z0-9_]{3,20}$');
  end if;
  if not exists (select 1 from pg_constraint where conname = 'profiles_bio_length') then
    alter table public.profiles add constraint profiles_bio_length
      check (bio is null or char_length(bio) <= 300);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'profiles_display_name_length') then
    alter table public.profiles add constraint profiles_display_name_length
      check (display_name is null or char_length(display_name) between 2 and 40);
  end if;
end;
$$;

create unique index if not exists profiles_handle_key on public.profiles (lower(handle)) where handle is not null;

-- The owner updates their own row; the policies already exist in supabase-schema.sql. This one
-- keeps a signed-in person from writing a handle that is already taken to somebody else: the
-- unique index above is the real guard, this just documents the intent for reviewers.

-- ---------------------------------------------------------------------------
-- achievements: a fixed catalogue, granted only by the function below
-- ---------------------------------------------------------------------------
create table if not exists public.achievements (
  code text primary key,
  category text not null,
  icon text not null,
  sort_order integer not null default 0
);

insert into public.achievements (code, category, icon, sort_order) values
  ('first_game',      'games',     '♟', 10),
  ('first_review',    'coach',     '✎', 20),
  ('reviews_5',       'coach',     '✎', 30),
  ('reviews_20',      'coach',     '✎', 40),
  ('lessons_3',       'academy',   '▣', 50),
  ('lessons_6',       'academy',   '▣', 60),
  ('level_quiz',      'academy',   '★', 70),
  ('first_tournament','tournament','♜', 80),
  ('active_week',     'streak',    '☀', 90)
on conflict (code) do nothing;

alter table public.achievements enable row level security;
drop policy if exists "achievements are readable by anyone signed in" on public.achievements;
create policy "achievements are readable by anyone signed in"
  on public.achievements for select to authenticated using (true);
grant select on public.achievements to authenticated;

create table if not exists public.user_achievements (
  user_id uuid not null references auth.users (id) on delete cascade,
  code text not null references public.achievements (code) on delete cascade,
  earned_at timestamptz not null default now(),
  primary key (user_id, code)
);

create index if not exists user_achievements_user_idx on public.user_achievements (user_id, earned_at desc);

alter table public.user_achievements enable row level security;
drop policy if exists "achievements are visible to their owner" on public.user_achievements;
create policy "achievements are visible to their owner"
  on public.user_achievements for select using (auth.uid() = user_id);
-- No insert/update/delete policy: only the security-definer function grants them.
grant select on public.user_achievements to authenticated;

-- ---------------------------------------------------------------------------
-- refresh_my_achievements: grants what the stored events already prove
--
-- Returns the codes that were just granted, so the interface can say "new achievement"
-- without polling. Calling it twice grants nothing the second time.
-- ---------------------------------------------------------------------------
create or replace function public.refresh_my_achievements()
returns text[]
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  progress jsonb;
  lessons integer;
  quiz boolean;
  games_count integer;
  reviews_count integer;
  tournaments_count integer;
  active_days integer;
  granted text[] := '{}';
  candidate text;
begin
  if uid is null then
    return '{}';
  end if;

  select coalesce(academy_progress, '[]'::jsonb) into progress from public.profiles where id = uid;
  if progress is null or jsonb_typeof(progress) <> 'array' then
    progress := '[]'::jsonb;
  end if;
  select count(*) into lessons from jsonb_array_elements_text(progress) as value
    where value not like 'quiz:%';
  select exists (
    select 1 from jsonb_array_elements_text(progress) as value where value like 'quiz:%'
  ) into quiz;
  select count(*) into games_count from public.games where owner_id = uid;
  select count(*) into reviews_count from public.reviews where owner_id = uid;
  select count(distinct day) into active_days from (
    select date_trunc('day', created_at) as day from public.reviews where owner_id = uid
      and created_at > now() - interval '7 days'
    union
    select date_trunc('day', coalesce(played_at, created_at)) as day from public.games where owner_id = uid
      and coalesce(played_at, created_at) > now() - interval '7 days'
  ) as days;

  -- tournament_entries belongs to the tournaments batch; stay silent if it is not there yet.
  begin
    select count(*) into tournaments_count from public.tournament_entries where user_id = uid;
  exception when undefined_table then
    tournaments_count := 0;
  end;

  for candidate in
    select code from (
      values
        ('first_game',       games_count >= 1),
        ('first_review',     reviews_count >= 1),
        ('reviews_5',        reviews_count >= 5),
        ('reviews_20',       reviews_count >= 20),
        ('lessons_3',        lessons >= 3),
        ('lessons_6',        lessons >= 6),
        ('level_quiz',       quiz),
        ('first_tournament', tournaments_count >= 1),
        ('active_week',      active_days >= 3)
    ) as rules (code, earned)
    where earned
  loop
    insert into public.user_achievements (user_id, code)
    values (uid, candidate)
    on conflict (user_id, code) do nothing;
    if found then
      granted := granted || candidate;
    end if;
  end loop;

  return granted;
end;
$$;

revoke all on function public.refresh_my_achievements() from public, anon;
grant execute on function public.refresh_my_achievements() to authenticated;

-- ---------------------------------------------------------------------------
-- my_activity_summary: the owner's real counts, in one round trip
--
-- The profile page uses this for the learning level, the achievement progress and the stats
-- row. It only ever returns the caller's own numbers.
-- ---------------------------------------------------------------------------
create or replace function public.my_activity_summary()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  progress jsonb;
  tournaments_count integer;
  active_days integer;
begin
  if uid is null then
    return null;
  end if;

  select coalesce(academy_progress, '[]'::jsonb) into progress from public.profiles where id = uid;
  if progress is null or jsonb_typeof(progress) <> 'array' then
    progress := '[]'::jsonb;
  end if;

  begin
    select count(*) into tournaments_count from public.tournament_entries where user_id = uid;
  exception when undefined_table then
    tournaments_count := 0;
  end;

  select count(distinct day) into active_days from (
    select date_trunc('day', created_at) as day from public.reviews
      where owner_id = uid and created_at > now() - interval '7 days'
    union
    select date_trunc('day', coalesce(played_at, created_at)) as day from public.games
      where owner_id = uid and coalesce(played_at, created_at) > now() - interval '7 days'
  ) as days;

  return jsonb_build_object(
    'games', (select count(*) from public.games where owner_id = uid),
    'reviews', (select count(*) from public.reviews where owner_id = uid),
    'tournaments', tournaments_count,
    'active_days', active_days,
    'lessons', (select count(*) from jsonb_array_elements_text(progress) as value where value not like 'quiz:%'),
    'quiz_passed', exists (select 1 from jsonb_array_elements_text(progress) as value where value like 'quiz:%'),
    'progress', progress
  );
end;
$$;

revoke all on function public.my_activity_summary() from public, anon;
grant execute on function public.my_activity_summary() to authenticated;

-- ---------------------------------------------------------------------------
-- delete_own_account: the account holder removes their own account
--
-- Deleting the auth row cascades to profiles, games, reviews, review moves and achievements.
-- The caller must type their own email, so a stray tap cannot delete an account, and only the
-- signed-in person can delete their own row.
-- ---------------------------------------------------------------------------
create or replace function public.delete_own_account(confirm_email text)
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  uid uuid := auth.uid();
  actual_email text;
begin
  if uid is null then
    raise exception 'not-signed-in' using errcode = '28000';
  end if;

  select email into actual_email from auth.users where id = uid;
  if actual_email is null then
    raise exception 'account-not-found' using errcode = 'P0002';
  end if;
  if lower(coalesce(confirm_email, '')) <> lower(actual_email) then
    raise exception 'email-mismatch' using errcode = '22023';
  end if;

  delete from auth.users where id = uid;
end;
$$;

revoke all on function public.delete_own_account(text) from public, anon;
grant execute on function public.delete_own_account(text) to authenticated;

-- ---------------------------------------------------------------------------
-- handle_taken: the one thing row level security hides from the browser
--
-- A person cannot read other people's profile rows, so the interface asks this instead of
-- selecting. It answers only yes or no, and never returns anybody's handle.
-- ---------------------------------------------------------------------------
create or replace function public.handle_taken(candidate text)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where handle is not null and lower(handle) = lower(trim(coalesce(candidate, '')))
  );
$$;

revoke all on function public.handle_taken(text) from public, anon;
grant execute on function public.handle_taken(text) to authenticated;

-- ---------------------------------------------------------------------------
-- public_profile: what a visitor may see, decided by the owner's privacy switches
--
-- Returns null when the profile is private or the handle does not exist, so a private profile
-- is indistinguishable from a missing one. Nothing here reads a row the owner did not publish.
-- ---------------------------------------------------------------------------
create or replace function public.public_profile(handle_input text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  p public.profiles%rowtype;
  privacy jsonb;
  show_bio boolean;
  show_joined boolean;
  show_learning boolean;
  show_achievements boolean;
  show_games boolean;
  show_stats boolean;
  result jsonb;
begin
  select * into p from public.profiles
    where handle is not null and lower(handle) = lower(trim(coalesce(handle_input, '')));
  if p.id is null then
    return null;
  end if;

  privacy := coalesce(p.privacy, '{}'::jsonb);
  if coalesce((privacy ->> 'public')::boolean, false) is not true then
    return null;
  end if;

  show_bio := coalesce((privacy ->> 'showBio')::boolean, true);
  show_joined := coalesce((privacy ->> 'showJoined')::boolean, true);
  show_learning := coalesce((privacy ->> 'showLearning')::boolean, true);
  show_achievements := coalesce((privacy ->> 'showAchievements')::boolean, true);
  show_games := coalesce((privacy ->> 'showGames')::boolean, false);
  show_stats := coalesce((privacy ->> 'showStats')::boolean, true);

  select jsonb_build_object(
    'handle', p.handle,
    'display_name', p.display_name,
    'avatar_url', p.avatar_url,
    'bio', case when show_bio then p.bio else null end,
    'joined_at', case when show_joined then p.created_at else null end,
    'learning', case when show_learning then jsonb_build_object(
      'lessons', (select count(*) from jsonb_array_elements_text(
        case when jsonb_typeof(coalesce(p.academy_progress, '[]'::jsonb)) = 'array' then coalesce(p.academy_progress, '[]'::jsonb) else '[]'::jsonb end
      ) as value where value not like 'quiz:%'),
      'quiz_passed', exists (select 1 from jsonb_array_elements_text(
        case when jsonb_typeof(coalesce(p.academy_progress, '[]'::jsonb)) = 'array' then coalesce(p.academy_progress, '[]'::jsonb) else '[]'::jsonb end
      ) as value where value like 'quiz:%')
    ) else null end,
    'stats', case when show_stats then jsonb_build_object(
      'games', (select count(*) from public.games g where g.owner_id = p.id and not coalesce(g.hidden, false)),
      'reviews', (select count(*) from public.reviews r where r.owner_id = p.id and not coalesce(r.hidden, false))
    ) else null end,
    'achievements', case when show_achievements then coalesce((
      select jsonb_agg(jsonb_build_object('code', ua.code, 'earned_at', ua.earned_at) order by ua.earned_at)
      from public.user_achievements ua where ua.user_id = p.id
    ), '[]'::jsonb) else '[]'::jsonb end,
    'games', case when show_games then coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', g.id,
        'pgn', g.pgn,
        'white_name', g.white_name,
        'black_name', g.black_name,
        'result', g.result,
        'time_class', g.time_class,
        'played_at', coalesce(g.played_at, g.created_at)
      ) order by coalesce(g.played_at, g.created_at) desc)
      from (
        select * from public.games
        where owner_id = p.id and not coalesce(hidden, false)
        order by coalesce(played_at, created_at) desc
        limit 10
      ) g
    ), '[]'::jsonb) else '[]'::jsonb end
  ) into result;

  return result;
end;
$$;

revoke all on function public.public_profile(text) from public;
grant execute on function public.public_profile(text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Avatars: one public bucket, each person writes only their own folder
--
-- The bucket is public-read because a public profile shows the picture; the file name carries
-- the user id, so a replacement overwrites instead of piling up files.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 2097152, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = 2097152,
  allowed_mime_types = array['image/png', 'image/jpeg', 'image/webp'];

drop policy if exists "avatars are readable by anyone" on storage.objects;
create policy "avatars are readable by anyone"
  on storage.objects for select using (bucket_id = 'avatars');

drop policy if exists "avatars are written by their owner" on storage.objects;
create policy "avatars are written by their owner"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "avatars are replaced by their owner" on storage.objects;
create policy "avatars are replaced by their owner"
  on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "avatars are deleted by their owner" on storage.objects;
create policy "avatars are deleted by their owner"
  on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

-- ---------------------------------------------------------------------------
-- sanity checks (run by hand, no effect on the schema)
-- ---------------------------------------------------------------------------
-- select handle, privacy from public.profiles;
-- select * from public.user_achievements;
-- select public.public_profile('somehandle');
