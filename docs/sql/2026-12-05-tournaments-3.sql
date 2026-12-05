-- Tournaments: the reminder query needs to read entries and tournament names directly.
--
-- The tables were created with RLS on and no policies and no grants, because every screen reads
-- through security-definer functions. The in-app reminder (NotificationBell) asks PostgREST
-- directly for `tournament_entries` with the tournament joined in, and got 403 on every page load.
--
-- Additive: read-only, and only what is already public on the tournaments page (who is registered,
-- and the tournament name, time and status). Nothing here allows writing.

grant select on public.tournaments to anon, authenticated;
grant select on public.tournament_entries to anon, authenticated;

drop policy if exists "tournaments are readable by anyone" on public.tournaments;
create policy "tournaments are readable by anyone"
  on public.tournaments for select
  to anon, authenticated
  using (true);

drop policy if exists "tournament entries are readable by anyone" on public.tournament_entries;
create policy "tournament entries are readable by anyone"
  on public.tournament_entries for select
  to anon, authenticated
  using (true);
