-- Drop table privileges nobody uses: TRUNCATE, REFERENCES and TRIGGER were
-- granted to anon and authenticated on every table in public. PostgREST does
-- not expose them, so they were not reachable from the browser, but they are
-- real privileges: any SQL path running as those roles could truncate a table.
--
-- Nothing in the app needs them. anon and authenticated keep the DML their
-- policies allow.

revoke truncate, references, trigger on all tables in schema public from anon, authenticated;
revoke truncate, references, trigger on all tables in schema public from public;

-- New tables should not pick the grants up again.
alter default privileges in schema public revoke truncate, references, trigger on tables from anon, authenticated;
alter default privileges in schema public revoke truncate, references, trigger on tables from public;
