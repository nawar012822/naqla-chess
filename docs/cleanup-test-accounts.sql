-- Test accounts left behind by the build agents. READ ONLY BY DEFAULT:
-- every delete below is commented out so nobody runs it by accident.
-- The owner account (ahmadnawar012822@gmail.com) is excluded everywhere and is
-- never deleted by this file.
--
-- Run the two SELECTs first, look at the list, then uncomment the matching DELETE.

-- 1. What would be removed ---------------------------------------------------
select u.id, u.email, u.created_at,
       coalesce((select r.role from public.user_roles r where r.user_id = u.id), 'user') as role,
       (select count(*) from public.games g where g.owner_id = u.id) as games,
       (select count(*) from public.posts p where p.author_id = u.id) as posts
from auth.users u
where u.email ilike any (array[
        'naqla.%', 'notif.test%', 'qa.%', 'test.%'
      ])
  and lower(u.email) <> 'ahmadnawar012822@gmail.com'
order by u.created_at;

-- 2. Reference rows that would block the delete -----------------------------
-- chat_messages.hidden_by has no ON DELETE SET NULL, so a staff account that
-- hid a message blocks its own deletion. Null those pointers first.
-- update public.chat_messages set hidden_by = null
--  where hidden_by in (select id from auth.users where email ilike 'naqla.%');

-- 3. The delete itself ------------------------------------------------------
-- delete from public.user_roles
--  where user_id in (select id from auth.users
--                     where email ilike any (array['naqla.%', 'notif.test%', 'qa.%', 'test.%'])
--                       and lower(email) <> 'ahmadnawar012822@gmail.com');
--
-- delete from auth.users
--  where email ilike any (array['naqla.%', 'notif.test%', 'qa.%', 'test.%'])
--    and lower(email) <> 'ahmadnawar012822@gmail.com';

-- 4. What is left afterwards -------------------------------------------------
-- select u.email, r.role from public.user_roles r join auth.users u on u.id = r.user_id;
