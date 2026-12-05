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

### 4. High, fixed: a player could set their own matchmaking rating

`matchmaking_queue` had one ALL policy for the owner plus INSERT and UPDATE
grants to `authenticated`, so a player could insert or update their own queue
row with any `rating`. Proven live: an insert with `rating: 3000` returned 201,
and an update moved a row from 1200 to 2900 with a 200. The rating on that row
is what pairing uses, so a player could choose their opponents. The leaderboard
reads ratings elsewhere, so this is queue integrity rather than a leaderboard
write, but it is the same class of hole as findings 1 and 2.

Fix: `docs/migrations/2026-12-05-lock-queue-and-invite-writes.sql`. The queue
is written only by `online_queue_join`, `online_queue_leave` and
`online_queue_status`, all SECURITY DEFINER, and no browser code reads the table
directly, so all direct access is revoked from `anon` and `authenticated`. A
trigger also refuses a browser-role write to `rating`, `user_id`, `game_id` or
`joined_at` in case a grant is ever added back. Verified live after applying:
the insert and the update both return 403 permission denied, and joining,
reading status and leaving the queue through the API still work.

### 5. Medium, fixed: a player could insert a forged invite row

`game_invites` granted INSERT and UPDATE to `authenticated`, with an insert
policy that only checked `host_id = auth.uid()`. A player could therefore insert
a row with a chosen `guest_id`, `status = 'accepted'` and any `game_id`. Proven
live: the forged insert returned 201 with the victim as guest. The UPDATE grant
turned out not to be exploitable: there is no UPDATE policy on the table, so an
update matched 0 rows. No browser code reads this table today (invites go
through `online_create_invite`, `online_invite_preview` and
`online_accept_invite`), so the practical impact is what a future reader would
trust, but it is the same consent hole as finding 2.

Fix in the same migration: all direct access revoked, plus a trigger that
refuses browser-role writes to `host_id`, `guest_id`, `code`, `status`,
`game_id`, `created_at` and `expires_at`. Verified live after: the forged insert
returns 403, and create, preview and accept still work end to end, including the
game they produce.

## Checked and clean

- Dependencies: `npm audit` reports 0 vulnerabilities, full tree and production
  only. Only major-version drift (vite 6 to 8, `@vitejs/plugin-react` 4 to 6,
  typescript 5 to 7), no advisories.
- Secrets in history: none. Scanned all 312 commits (4.2 MB of diff) and the
  working tree for
  Supabase secret keys, GitHub tokens, AWS keys, Google API keys, OpenAI and
  Anthropic keys, Vercel and Cloudflare tokens, Slack tokens, private key
  blocks and JWT-shaped strings. No `.env`, key or credential file was ever
  added. The scanner is `scripts/secret-scan.mjs` (`--history` for the full
  log), and `tests/secret-scan.test.mjs` holds a fabricated key for every
  pattern, so a regex that stops matching fails a test instead of reporting a
  clean scan. Verified the history path end to end on a scratch repository with
  a planted fake key: it was caught and the run exited 1.
- Row level security: all 50 tables in `public` have RLS enabled (checked again
  at the end of the pass, after the other tracks had added tables). 13 have no
  policy at all, which means deny-all to the browser roles; they are reached
  through `SECURITY DEFINER` functions or have no grants: `chat_messages`,
  `chat_rooms`, `client_errors`, `community_stickers`, `daily_challenges`,
  `post_comments`, `post_reactions`, `posts`, `push_config`, `puzzles`,
  `tournament_pairings`, `tournament_rounds`, `user_presence`. Every other table
  that holds player data has at least one policy, and each of those was read to
  confirm it scopes to the owner or to staff.
- Table privileges: `TRUNCATE`, `REFERENCES` and `TRIGGER` were granted to
  `anon` and `authenticated` on every table in `public`. PostgREST does not
  expose them, but they are real privileges. Revoked by
  `docs/migrations/2026-12-05-revoke-unused-table-grants.sql`, together with the
  default privileges so new tables do not pick them up. Verified after: zero
  such grants remain for those roles, and the live signed-out probe still
  passes 46 tables.
- Admin and moderation functions: all 33 of `admin_*`, `mod_*`,
  `reports_list`, `report_set_status` and `report_result` were called as anon
  and as a non-staff account. Every one refused or returned empty, and the
  before and after snapshots showed no rows changed by the probes.
- Anon-callable helpers (`are_friends`, `is_muted`, `is_blocked_pair`,
  `can_see_post`, `community_media_ok`) answer questions about a pair of
  players. They stay callable on purpose: policies on `posts`, `dm_threads` and
  the rest call them, PostgREST evaluates a policy as the calling role, so
  revoking EXECUTE would break those policies. What they return is narrow
  (whether two players are friends, muted or blocked), and none of them returns
  a row or a message body.

## Residual notes, not fixed

- Two-account probes leave throwaway accounts behind if a run is interrupted;
  the accounts and their rows are deleted after each run (see the checklist).
- Rate limiting on `/api/*` is per-IP and in-memory per edge instance. It stops
  casual abuse, not a distributed one.
