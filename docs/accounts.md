# Accounts, profile, privacy and deletion

Written 5 December 2026 with the accounts batch (commit `db78c5a` and the profile performance
follow-up). It answers the questions the commissioning document asks for: what is stored, what is
public, what deletion removes, and which parts still need the owner.

## What an account stores

| Where | What |
| --- | --- |
| Supabase `auth.users` | email, password hash (never a plain password), confirmation and last-sign-in times, refresh tokens per device |
| `public.profiles` | display name, username (handle), bio, avatar URL, locale, board preferences, academy progress, privacy switches |
| `public.games`, `public.reviews`, `public.review_moves` | saved PGNs, the coach review of each, and the flagged moves |
| `public.user_achievements` | which achievements were granted, and when |
| Storage `avatars/` | the uploaded picture, one file per person under `<user id>/` |

The browser only ever holds the publishable key. Every row is protected by row level security, and
anything that needs to see more than one row (handle availability, a public profile, deleting an
account) runs in a security-definer function that checks `auth.uid()` itself.

## What is public

Nothing, by default. A profile is only reachable at `/player?u=<handle>` when the owner turns
"public profile" on, and even then each block is switched separately: bio, join date, learning
level, achievements (shown as the badge grid), numbers, ratings, tournament record, and published
games (last ten). A private profile answers exactly like a missing one, so it cannot be probed for
existence, and the social page at `/players/<id>` asks the same function before it prints anything.

Ratings come from `user_ratings` and only for categories the person has played. The tournament
record comes from `tournament_entries`, skips canceled tournaments and skips entries the organiser
removed. Both blocks are read through `public_profile`, so the switches are enforced in the
database rather than in the page.

## What deletion removes

The person deletes their own account from Settings, after typing their own email. The database
function `delete_own_account` checks the typed email against the account's email and then deletes
the `auth.users` row, which cascades to:

- the profile,
- every saved game, its review and its flagged moves,
- every granted achievement,
- every refresh token, so every device is signed out.

Nothing of the account remains afterwards; there is no soft delete and no copy kept elsewhere.
The only exception is what any web server keeps outside the database: request logs held by Cloudflare
and Supabase under their own retention periods, which this project does not control and does not
read. That is worth stating in the privacy page before launch.

## Email confirmation and password reset

Both are built and work when the project has them on. They need three settings the owner controls
in Supabase (Authentication → URL Configuration, and Authentication → Emails → SMTP Settings):

1. Site URL: `https://naqla-chess-test.pages.dev` (the canonical host; the old `naqla-chess.vercel.app` value predates the move to Cloudflare Pages)
2. Redirect URLs: `https://naqla-chess-test.pages.dev/**`, `https://naqla-chess.vercel.app/**`, `http://localhost:5173/**`,
   `http://localhost:4173/**` (set; the two localhost entries exist only so a developer can test a
   reset link against a local build, and can be removed when that is no longer needed)
3. SMTP credentials before turning "Confirm email" back on.

Until SMTP is configured, Supabase's built-in sender is heavily rate limited and its recovery
endpoint refuses addresses it considers undeliverable (for example `example.com`), so a reset email
cannot be delivered. The pages handle that honestly: they say the request was refused instead of
pretending it was sent.

## Achievements

Nine achievements, granted only by `refresh_my_achievements()` from events already stored: a saved
game, the first coach review, five and twenty reviews, three and six finished lessons, a passed
placement quiz, a first tournament entry, and activity on three days in a week. Calling it again
grants nothing new, and the browser cannot insert an achievement row: there is no insert policy.

Online play, rating, puzzle and tournament achievements came later, once those events existed in the
database: `first_win`, `wins_10`, `win_streak_3`, `win_streak_5`, `rating_up_100`, `rating_1400`,
`rating_1600`, the puzzle counts, puzzle streaks and puzzle rating, the daily-lesson streaks, and the
tournament podium and winner. Thirty in all, and every one is measured from a stored row, never from
a number the browser sends.

Each new grant also writes one in-app notification (`kind = 'achievement'`, learning category, dedupe
key `achievement:<code>`), so the player is told instead of the badge appearing silently. The
learning switch and the global mute are respected, and a second refresh never repeats a message.
That insert lives in `docs/supabase-achievements-notify.sql`.

## The achievements side of the admin panel

The product grants achievements only from stored events, so the admin surface is deliberately small:
correcting a record. `docs/supabase-admin-achievements.sql` adds the functions, all security definer
and all guarded by `has_role(array['owner','admin'])` inside the database:

- `admin_achievement_search(p_query, p_limit)` — players by handle or display name, with how many
  achievements each holds.
- `admin_achievement_of(p_user)` — the codes one player holds.
- `admin_achievement_grant(p_user, p_code, p_reason)` and `admin_achievement_revoke(...)` — one
  achievement at a time, with a written reason. A grant that changes nothing reports `changed: false`
  and writes no notice; a real grant writes one notification so the player sees it. A revoke is
  silent to the player and audited like the grant.
- `admin_achievement_history(p_limit)` — the last achievement changes from `audit_log`.

Every change lands in `audit_log` with the actor, the target and the reason. The client side is
`src/features/admin/achievements.ts` and `src/components/admin/AchievementsAdminPanel.tsx`; the
admin shell only has to mount `<AchievementsAdminPanel />` in a tab. Verified locally at 390 px:
search, select, grant, revoke, history, and a signed-in non-admin being refused.

### Audit rows survive the staff account

`audit_log.actor_id` points at `auth.users` with `ON DELETE SET NULL`, so deleting a staff account
used to erase who did what. `docs/supabase-admin-achievements-audit.sql` makes the achievements
functions (grant, revoke) and `admin_remove_avatar` copy the actor's id, email and handle into the
audit `detail` at write time. The history function returns that name, so the panel still shows who
made a change after that account is gone.

### Staff badges on a profile reached by handle

`public.profiles` is readable only by its owner and `public.user_roles` only by the person and the
owner, so a visitor page opened from a shared link has no way to learn the profile belongs to staff.
`docs/migrations/2026-12-06-public-badges.sql` adds `public_profile_badges(handle)`: it returns
`{handle, roles}` for a public profile and null otherwise, exposes no user id and no private column,
and does not widen `public.profiles`. The client helper is `loadPublicBadges(handle)` in
`src/lib/supabase.ts`.
