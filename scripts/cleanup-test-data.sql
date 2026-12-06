-- Remove every test identity and the rows it produced, so the project a reviewer opens holds only
-- real accounts.
--
-- Run with scripts/cleanup-test-data.mjs, which prints before and after counts (--dry-run runs this
-- file and rolls it back, so the statements are proven to work without deleting anything).
--
-- The rule is a keep-list, not a pattern. Exactly two accounts are kept:
--   f05ace02-d4d6-4787-98c5-be54963e9de2  ahmadnawar012822@gmail.com
--   62a6bd8a-30d3-4b09-87e0-d4536fe54936  ahmadnawar012822+mostafa@gmail.com
-- Every other account is deleted, whatever its local part, because test accounts were created on
-- more than one domain (naqla.c2@example.com, twodevice@naqla.test, ...) and a pattern on one
-- domain silently missed the other.
--
-- One guard remains, and it works the other way round: an account that is neither kept nor on a
-- throwaway test domain is left alone and named, because a person's real address must never be
-- deleted by a sweep that cannot tell it apart from test data. Those rows are listed as
-- "unclassified" and the run exits non-zero naming them; they are deleted only after a person
-- looks at the name.
--
-- Safe to run twice: a row that is already gone simply matches nothing.
--
-- What this file cannot do: delete storage objects (avatars, community) that the test accounts
-- uploaded. That needs the service_role key or the database password, which this project does not
-- hand out; those objects are listed in the handover note instead.

begin;

create temporary table protected_ids (id uuid primary key) on commit drop;
insert into protected_ids (id) values
  ('f05ace02-d4d6-4787-98c5-be54963e9de2'),
  ('62a6bd8a-30d3-4b09-87e0-d4536fe54936');

-- Accounts this run will not touch: the two kept ones, plus anything that is not obviously a
-- throwaway test address. The second group is reported by name and left in place.
create temporary table unclassified on commit drop as
select u.id, u.email from auth.users u
where u.id not in (select id from protected_ids)
  and u.email !~* '@(example\.(com|net|org)|naqla\.test|test|invalid|localhost|mailinator\.com|yopmail\.com)$';

create temporary table targets on commit drop as
select u.id, u.email from auth.users u
where u.id not in (select id from protected_ids)
  and u.id not in (select id from unclassified);

-- Games and everything hanging off them.
delete from public.online_moves
where game_id in (select id from public.online_games
                  where white_id in (select id from targets) or black_id in (select id from targets));
delete from public.review_moves
where review_id in (select id from public.reviews where owner_id in (select id from targets))
   or owner_id in (select id from targets);
delete from public.review_sync_failures where owner_id in (select id from targets);
delete from public.reviews where owner_id in (select id from targets);
delete from public.rating_history where user_id in (select id from targets);
delete from public.online_games
where white_id in (select id from targets) or black_id in (select id from targets);
delete from public.game_invites
where host_id in (select id from targets) or guest_id in (select id from targets);
delete from public.game_challenges
where challenger_id in (select id from targets) or opponent_id in (select id from targets);
delete from public.matchmaking_queue where user_id in (select id from targets);
delete from public.games where owner_id in (select id from targets);

-- Social rows.
delete from public.post_reactions where user_id in (select id from targets);
delete from public.post_comments where author_id in (select id from targets);
delete from public.posts where author_id in (select id from targets);
delete from public.dm_messages where sender_id in (select id from targets);
delete from public.dm_threads
where user_a in (select id from targets) or user_b in (select id from targets);
delete from public.chat_messages where author_id in (select id from targets);
delete from public.follows
where follower_id in (select id from targets) or followee_id in (select id from targets);
delete from public.friend_requests
where from_id in (select id from targets) or to_id in (select id from targets);
delete from public.friendships
where user_a in (select id from targets) or user_b in (select id from targets);
delete from public.user_blocks
where blocker_id in (select id from targets) or blocked_id in (select id from targets);
delete from public.reports
where reporter_id in (select id from targets) or target_id in (select id from targets);

-- Notifications, preferences, push.
delete from public.notifications
where user_id in (select id from targets) or sender_id in (select id from targets);
delete from public.notification_prefs where user_id in (select id from targets);
delete from public.push_subscriptions where user_id in (select id from targets);

-- Learning, puzzles, ratings, achievements, presence.
-- leaderboard, profile_learning_level and rating_progress_* are views over these tables, so they
-- follow their base rows and cannot be deleted from directly.
delete from public.puzzle_attempts where owner_id in (select id from targets);
delete from public.puzzle_progress where owner_id in (select id from targets);
delete from public.puzzle_review where owner_id in (select id from targets);
delete from public.puzzle_skill where owner_id in (select id from targets);
delete from public.profile_privacy where user_id in (select id from targets);
delete from public.user_ratings where user_id in (select id from targets);
delete from public.user_achievements where user_id in (select id from targets);
delete from public.user_roles where user_id in (select id from targets);
delete from public.user_presence where user_id in (select id from targets);
delete from public.app_admins where user_id in (select id from targets);

-- Tournament rows a test account sat in. The tournaments themselves are matched by name only.
delete from public.tournament_entries
where user_id in (select id from targets)
   or tournament_id in (select id from public.tournaments
                        where name ilike '%proof%' or name ilike 'e2e %' or name like '%اختبار%');
delete from public.tournament_pairings
where white_id in (select id from targets) or black_id in (select id from targets)
   or round_id in (select id from public.tournament_rounds
                   where tournament_id in (select id from public.tournaments
                                           where name ilike '%proof%' or name ilike 'e2e %' or name like '%اختبار%'));
delete from public.tournament_rounds
where tournament_id in (select id from public.tournaments
                        where name ilike '%proof%' or name ilike 'e2e %' or name like '%اختبار%');
delete from public.tournaments
where name ilike '%proof%' or name ilike 'e2e %' or name like '%اختبار%';

-- public.audit_log is deliberately NOT touched here.
--
-- It is the record of what happened in the project, and deleting a test account does not remove
-- its rows: audit_log.actor_id is a foreign key to auth.users with ON DELETE SET NULL, so the row
-- survives with actor_id null, and the audit_keep_actor trigger has already copied the actor's
-- email into detail->>'actor_email'. The history of a test account is therefore still readable
-- after the account is gone, and this sweep leaves it that way.
--
-- This is also why an earlier version of this file was wrong to delete those rows: it destroyed
-- evidence that no cascade would have destroyed.
delete from public.profiles where id in (select id from targets);
delete from auth.users where id in (select id from targets);

commit;
