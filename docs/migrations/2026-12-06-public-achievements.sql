-- 2026-12-06: earned achievements on public profiles.
-- Additive. Applied to production.
--
-- Why: user_achievements had a single SELECT policy, owner-only ("achievements are visible to
-- their owner", auth.uid() = user_id). The profile badge code (loadBadges in
-- src/features/profile/badges.ts) reads that table for whichever profile is open, so an
-- achievement granted in the panel was visible only to the player who earned it and never
-- appeared on their public profile. The database said earned, the profile said nothing.
--
-- The catalog holds gameplay and progress keys only - categories streak, academy, games, coach,
-- tournament, puzzles, rating - so showing them on a public profile discloses no moderation or
-- internal state. If an internal badge key is ever added, this policy must be narrowed first.
--
-- Scope: only active profiles marked public in public_profiles. A private profile and a
-- suspended account keep their achievements to themselves, and the owner always sees their own.
--
-- REVERSAL:
--   drop policy if exists "achievements are visible with a public profile" on public.user_achievements;

drop policy if exists "achievements are visible with a public profile" on public.user_achievements;

create policy "achievements are visible with a public profile"
on public.user_achievements
for select
to authenticated
using (
  exists (
    select 1
    from public.public_profiles p
    where p.id = user_achievements.user_id
      and p.is_public
  )
);
