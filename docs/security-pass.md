# Security pass, 2026-12-05

Scope agreed with the owner: dependency audit, secrets in git history, row level
security coverage on every table that holds player data, and whether admin-only
database functions can be called without the role check. Nothing here changes
production data; the two fixes below were additive and applied after a backup.

Method: a full clone of the repository (302 commits) scanned with a key-pattern
regex; `npm audit` for both the full tree and production only; the live project
read through the Supabase management API (`pg_class`, `pg_policies`,
`pg_proc`, `information_schema`); every `admin_*`, `mod_*` and report function
called through the real HTTP API as an anonymous client and as a throwaway
non-staff account, with a before and after snapshot of the rows they touch.

## Findings

### 1. Critical, fixed: a suspended or muted player could lift their own suspension

`profiles` allowed a player to update their own row, including `status`,
`suspended_reason`, `suspended_until` and `chat_muted_until`. Any suspended
player could send one PATCH and be unsuspended, and any muted player could clear
the mute. Proven live: a probe account set its own `status` from `suspended`
back to `active`.

Fix: `docs/migrations/2026-12-05-profile-protected-columns.sql`, a before-update
trigger that rejects changes to those four columns unless the caller is a staff
role (moderation functions run as the definer, so they still work). Verified
live after applying: the same attack returns `protected-column`, an ordinary
bio edit still succeeds, and `mod_set_user_status` still suspends and restores a
player.

### 2. High, fixed: a friend request could be redirected to any player

`friend_requests` let the recipient update the row, including `from_id`. A
recipient could take a request addressed to them, rewrite `from_id` to any
player, and accept it, creating a friendship without that player's consent. A
friendship is what unlocks direct messages and challenges, so this was a route
into another player's private messages.

Fix: `docs/migrations/2026-12-05-lock-participant-columns.sql`, triggers on
`friend_requests` and `game_challenges` that lock the participant columns after
insert. Verified live: the forged accept returns `protected-column`, an honest
accept still works, and an opponent PATCH that rewrites `challenger_id` on a
challenge is refused with `42501`.

### 3. Medium, open, owner decision: sign-up has no email confirmation and no CAPTCHA

Email confirmation is off in the live project and there is no CAPTCHA on sign-up
or sign-in. Anyone can create accounts in bulk with addresses they do not own,
and each one can post, message and enter tournaments. Rate limiting (see below)
slows this but does not stop it. Turning confirmation on is a one-setting change
in the dashboard, but it breaks existing unconfirmed accounts, so it is the
owner's call. Turnstile is the other half and needs a Cloudflare action.

## Checked and clean

- Dependencies: `npm audit` reports 0 vulnerabilities, full tree and production
  only. Only major-version drift (vite 6 to 8, `@vitejs/plugin-react` 4 to 6,
  typescript 5 to 7), no advisories.
- Secrets in history: none. Scanned all 302 commits and the working tree for
  Supabase secret keys, GitHub tokens, AWS keys, Google API keys, OpenAI and
  Anthropic keys, Vercel and Cloudflare tokens, Slack tokens, private key
  blocks and JWT-shaped strings. No `.env`, key or credential file was ever
  added. Caveat: the pattern set was not sanity-tested against a known positive
  file, so treat this as strong but not exhaustive.
- Row level security: all 50 tables in `public` have RLS enabled (checked again
  at the end of the pass, after the other tracks had added tables). 13 have no
  policy at all, which means deny-all to the browser roles; they are reached
  through `SECURITY DEFINER` functions or have no grants: `chat_messages`,
  `chat_rooms`, `client_errors`, `community_stickers`, `daily_challenges`,
  `post_comments`, `post_reactions`, `posts`, `push_config`, `puzzles`,
  `tournament_pairings`, `tournament_rounds`, `user_presence`. Every other table
  that holds player data has at least one policy, and each of those was read to
  confirm it scopes to the owner or to staff.
- Admin and moderation functions: all 33 of `admin_*`, `mod_*`,
  `reports_list`, `report_set_status` and `report_result` were called as anon
  and as a non-staff account. Every one refused or returned empty, and the
  before and after snapshots showed no rows changed by the probes.
- Anon-callable helpers (`are_friends`, `is_muted`, `is_blocked_pair`,
  `can_see_post`, `community_media_ok`) answer questions about a pair of
  players. They are needed inside RLS policies and must stay callable; the
  information they leak is narrow. Left as is.

## Residual notes, not fixed

- `matchmaking_queue` lets a player write their own row, including `rating`.
  `game_invites` grants broad insert and update to signed-in users. Both rely on
  column-level checks in the client. Not exploited in testing; worth locking
  down the same way as findings 1 and 2 when there is time.
- Default `TRUNCATE`, `REFERENCES` and `TRIGGER` privileges are still granted to
  `anon` and `authenticated` on many tables. PostgREST does not expose those, so
  they are not reachable from the browser, but revoking them is good hygiene.
- Rate limiting on `/api/*` is per-IP and in-memory per edge instance. It stops
  casual abuse, not a distributed one.
