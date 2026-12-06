-- Remove every test identity and its data, so the project a reviewer opens has only real accounts.
--
-- Run with scripts/cleanup-test-data.mjs, which prints before and after counts.
-- Safe to run twice: every statement only matches test patterns.
--
-- Deliberately kept: the owner's account (ahmadnawar012822@gmail.com) and his alias
-- (ahmadnawar012822+naqlacheck@gmail.com), and anything not matching a test pattern.

begin;

create temporary table targets on commit drop as
select id, email from auth.users
where (email like 'naqla.%@example.com'
    or email like 'probe-%@naqla.test'
    or email like 'twodevice@naqla.test'
    or email like 'notif.test%@example.com'
    or email like 'qa.game%@example.com'
    or email like 'loadtest.%'
    or email like 'keyprobe.%'
    or email like 'loadprobe.%'
    or email like 'oneuser.%')
  and email not in ('ahmadnawar012822@gmail.com', 'ahmadnawar012822+naqlacheck@gmail.com');

-- Games and everything hanging off them.
delete from public.online_moves
where game_id in (select id from public.online_games
                  where white_id in (select id from targets) or black_id in (select id from targets));
delete from public.online_games
where white_id in (select id from targets) or black_id in (select id from targets);
delete from public.game_invites
where host_id in (select id from targets) or guest_id in (select id from targets);

-- Social and notification rows the test accounts produced.
delete from public.notifications where user_id in (select id from targets);
delete from public.reviews where user_id in (select id from targets);
delete from public.review_sync_failures where user_id in (select id from targets);
delete from public.user_achievements where user_id in (select id from targets);

-- The profiles, then the logins themselves.
delete from public.profiles where id in (select id from targets);
delete from auth.users where id in (select id from targets);

-- Test tournaments and the rows that reference them.
delete from public.tournament_entries
where tournament_id in (select id from public.tournaments
                        where name ilike '%proof%' or name ilike 'e2e %' or name like '%اختبار%');
delete from public.tournaments
where name ilike '%proof%' or name ilike 'e2e %' or name like '%اختبار%';

commit;
