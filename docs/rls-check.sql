-- NAQLA Chess: proof that row level security actually separates two accounts.
--
-- Run this after docs/supabase-schema.sql, in the same SQL editor. It creates two throwaway
-- users, gives each a game, then reads the tables the way the browser reads them (as the
-- `authenticated` role with that user's id) and checks that neither can see the other.
-- Everything it creates is deleted at the end, including on failure.
--
-- Nothing here touches real users: the addresses end in @naqla.invalid and the ids are fixed.

begin;

-- ---------------------------------------------------------------------------
-- two test accounts
-- ---------------------------------------------------------------------------
insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data)
values
  ('11111111-1111-4111-8111-111111111111', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'rls-check-a@naqla.invalid', crypt('rls-check-not-a-password', gen_salt('bf')), now(), now(), now(),
   '{"provider":"email","providers":["email"]}', '{"display_name":"RLS check A"}'),
  ('22222222-2222-4222-8222-222222222222', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'rls-check-b@naqla.invalid', crypt('rls-check-not-a-password', gen_salt('bf')), now(), now(), now(),
   '{"provider":"email","providers":["email"]}', '{"display_name":"RLS check B"}')
on conflict (id) do nothing;

-- the sign-up trigger should have made one profile per account
do $$
begin
  if (select count(*) from public.profiles where id in ('11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222')) <> 2 then
    raise exception 'the sign-up trigger did not create a profile for each account';
  end if;
end;
$$;

insert into public.games (owner_id, source, external_id, pgn, white_name, black_name, result)
values
  ('11111111-1111-4111-8111-111111111111', 'chesscom', '111', '1. e4 e5 *', 'A', 'B', '1-0'),
  ('22222222-2222-4222-8222-222222222222', 'chesscom', '222', '1. d4 d5 *', 'C', 'D', '0-1')
on conflict (owner_id, source, external_id) do nothing;

insert into public.reviews (owner_id, game_id, plies, blunders, mistakes, inaccuracies, truncated)
select '11111111-1111-4111-8111-111111111111', id, 2, 1, 0, 0, false
from public.games where owner_id = '11111111-1111-4111-8111-111111111111' and external_id = '111'
on conflict do nothing;

insert into public.reviews (owner_id, game_id, plies, blunders, mistakes, inaccuracies, truncated)
select '22222222-2222-4222-8222-222222222222', id, 2, 0, 1, 0, false
from public.games where owner_id = '22222222-2222-4222-8222-222222222222' and external_id = '222'
on conflict do nothing;

-- ---------------------------------------------------------------------------
-- read as account A, then as account B
-- ---------------------------------------------------------------------------
do $$
declare
  a constant uuid := '11111111-1111-4111-8111-111111111111';
  b constant uuid := '22222222-2222-4222-8222-222222222222';
  seen_games integer;
  seen_reviews integer;
  seen_profiles integer;
  foreign_rows integer;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set local role authenticated;

  select count(*) into seen_games from public.games;
  select count(*) into seen_reviews from public.reviews;
  select count(*) into seen_profiles from public.profiles;
  select count(*) into foreign_rows from public.games where owner_id = b;

  if seen_games <> 1 then raise exception 'account A sees % games, expected 1', seen_games; end if;
  if seen_reviews <> 1 then raise exception 'account A sees % reviews, expected 1', seen_reviews; end if;
  if seen_profiles <> 1 then raise exception 'account A sees % profiles, expected 1', seen_profiles; end if;
  if foreign_rows <> 0 then raise exception 'account A can read % of account B''s games', foreign_rows; end if;

  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  set local role authenticated;

  select count(*) into seen_games from public.games;
  select count(*) into foreign_rows from public.games where owner_id = a;
  if seen_games <> 1 then raise exception 'account B sees % games, expected 1', seen_games; end if;
  if foreign_rows <> 0 then raise exception 'account B can read % of account A''s games', foreign_rows; end if;

  -- a signed-out visitor sees nothing at all
  reset role;
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  set local role anon;
  select count(*) into seen_games from public.games;
  select count(*) into seen_reviews from public.reviews;
  if seen_games <> 0 or seen_reviews <> 0 then
    raise exception 'a signed-out visitor can read % games and % reviews', seen_games, seen_reviews;
  end if;

  reset role;
  raise notice 'row level security holds: each account sees only its own rows, and signed-out sees none';
end;
$$;

-- ---------------------------------------------------------------------------
-- put the database back the way it was
-- ---------------------------------------------------------------------------
delete from auth.users where id in ('11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222');

commit;
