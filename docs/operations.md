# Operations runbook

Everything here uses free tools. Nothing in it needs a paid plan.

## Where things run

| Part | Where | Notes |
| --- | --- | --- |
| Site and `/api/*` functions | Cloudflare Pages, project `naqla-chess-test` | Deployed from `main` by the build track. |
| Database, auth, realtime | Supabase free project `kitkcnprrplukogmyddk` | The free plan has **no automatic backups**. Use the scripts below. |
| Host | Cloudflare Pages, project `naqla-chess-test` (the only host) | |

## Security headers and limits

- `public/_headers` sets the CSP, `X-Frame-Options`, HSTS, COOP, `Permissions-Policy`, `Referrer-Policy` and cache rules. Cloudflare Pages is the only host, so this file is the only place they live; `tests/headers.test.mjs` guards the important parts.
- If a new feature loads something from another origin (images, fonts, an API), add that origin to the matching CSP directive, or the browser blocks it. Check the console for `Content Security Policy` errors after every such change.
- `functions/api/_middleware.ts` limits each client address per `/api` path (coach 20/min, move 120/min, push 60/min, others 60/min) and refuses bodies over 64 KB. Counters live in memory per Cloudflare isolate, so this is a brake on bursts, not an exact quota.
- Sign-in, sign-up, OTP and token limits are enforced by Supabase Auth for every client (Authentication, Rate Limits). The email-sending limit is low (2 per hour) until custom SMTP is set up.
- Password minimum is 8 characters (Supabase Auth setting and the forms).

## Monitoring: is the site up, and is it erroring?

    node scripts/health-check.mjs

Six checks, no dependencies, exit 0 when everything passes and 1 when anything fails. It checks that the site answers, that a deep route answers (the app shell is served for it), that the hashed asset files the page references actually load, that the security policy header is served, that the database answers the same signed-out query the app makes, the `leaderboard` view a visitor's first page reads (when `SUPABASE_URL` and `SUPABASE_ANON_KEY` are set), and how many client errors the last hour has seen (when `SUPABASE_ACCESS_TOKEN` and `SUPABASE_PROJECT_REF` are set, budget 25 by default). Each failing line names what broke.

Proven on 2026-12-06: it passes against the live site and fails with three named lines against a deliberately broken copy (a 500 deep route, a 404 asset, no security policy). `tests/health-check.test.mjs` keeps both directions honest, including the database line: it must pass when the view anon is granted answers and fail when the database refuses. That database probe once pointed at `puzzles`, a table anon may not read by design, so it could never pass on a healthy project; the test now pins the probe to a view anon is actually granted.

What runs it today: nothing automatic. A free external uptime monitor pointed at `https://naqla-chess-test.pages.dev/` is the cheapest real alert and needs an account the owner would have to create; a scheduled runner inside our own infrastructure needs either a Cloudflare cron credential or a GitHub token with `workflow` scope, and we have neither. Until one of those exists, the honest position is that a person has to run the command above, so a site that is down is noticed only when someone looks.

## Backups

### What this backup does not cover, in plain words

`auth.users` and storage objects are not in it. A database loss therefore means every login is gone and every avatar and community image with it, and people have to register again: the profile rows survive but point at user ids that no longer exist. Neither is `push_config`, a secret, which is skipped on purpose.

A backup that sits only on the machine that took it is not a disaster-recovery backup, which is what this one is today. Nothing takes it on a schedule: there is no cron, so the newest backup is only as new as the last time a person ran it. Where backups live, and whether to pay for Supabase's own daily backups, is the owner's decision, not something this repo can settle.

### The one command that takes and verifies a backup

Run from a trusted machine, not from CI logs:

    SUPABASE_ACCESS_TOKEN=<token with database read> SUPABASE_PROJECT_REF=kitkcnprrplukogmyddk npm run backup && npm run restore-check -- "backups/$(ls -t backups | head -1)"

That takes the backup and immediately restores it into a scratch database, so it prints either the row counts that matched or the mismatch. If it does not say the counts matched, there is no backup.

It reads every public table and writes `backups/<timestamp>/` with `schema.json`, `policies.json`, `functions.json`, `data/<table>.json` and `manifest.json` (row counts and sha256 per file). `push_config` (a secret) is never written. The folder is git-ignored. It holds personal data: keep it private, never commit it, never put it on a public link.

Not included, as above: `auth.users` (emails, password hashes) and storage files (profile pictures).

A complete dump needs `pg_dump` with the database connection string, which means the owner handing over the database password. That has not been asked for and is not the plan today; the honest position is that this JSON backup is what we have, and the two gaps above are what it costs.

Suggested rhythm: one backup before every database migration, and a weekly one while the site is in use. Keep the last 4.

## Restore check (safe, never touches production)

    npm run restore-check -- backups/<timestamp>

It builds an empty in-memory Postgres (PGlite, runs locally), recreates every table, loads every file, then compares each table's row count and each file's checksum with the manifest. It exits non-zero on any mismatch. Run it right after each backup: a backup that was never restored is not a backup.

Last verified: 2026-12-06 03:19 UTC against production: 52 tables, 1032 rows, all counts and checksums matched, and a spot check of four profiles, three tournaments and the puzzle count agreed with live. That backup was also checked row by row against live data, not only against its own manifest.

### Restoring for real

Only with the owner's approval, and only into a new or emptied project, never over live data without a fresh backup of the live data first.

1. Make a fresh backup of the current state with the one command above.
2. Create the schema from the SQL files in `docs/` (and `docs/sql`, `docs/migrations`) in order, or from a `pg_dump` custom dump with `pg_restore`.
3. Load the rows: for each `data/<table>.json`, `insert into public.<table> select * from jsonb_populate_recordset(null::public.<table>, '<file contents>'::jsonb)`.
4. Re-create auth users by hand: the JSON backup has no auth data, so every account has to be invited again and its new user id matched to the surviving profile row.
5. Run the RLS suite (below) and the smoke test before pointing the site at it.

## Row level security

All 46 public tables have RLS switched on. 36 have policies. The other 10 have none, which means no direct access: they are only reachable through the `security definer` functions. `docs/rls-check.sql` proves two accounts cannot read each other's private rows. Run it in the Supabase SQL editor after schema changes. It cleans up after itself.

## Monitoring (free)

- Cloudflare Pages: Deployments tab shows every build and rollback. Web Analytics (free, no cookies) can be turned on in the dashboard.
- Uptime: add the site URL and `/api/coach` (expects 401 without a token) to a free uptime checker such as UptimeRobot or Better Stack free tier. Alert by email.
- Supabase: Reports and Logs in the dashboard (API, Auth, Postgres). Watch database size against the 500 MB free limit and egress against the free quota.
- Moderation inbox: the Admin page shows open reports and alerts.

## Browser error reporting (free, built in)

The app reports unhandled errors (at most 5 per visit, no email, no user id, no query string) to the database. It stays quiet until the SQL is applied; before that, the first failed report switches it off for the visit.

Apply once, with the owner's tooling (additive: one table, three functions, nothing dropped):

1. Take a backup first (`npm run backup`).
2. Supabase dashboard, SQL Editor, paste `docs/migrations/2026-12-05-client-errors.sql`, Run. It is safe to run twice.
3. Check: `select count(*) from public.client_errors;` returns 0 (run as the project owner in the SQL editor).
4. Open the live site, run `throw new Error("test")` in the browser console, wait a few seconds, rerun the count: 1.
5. Staff read the list with `select public.admin_client_errors(50);` while signed in as owner or admin (an Admin page tab can call the same function). `select public.admin_clear_client_errors();` empties it.

Limits: 30 reports a minute for the whole site, the same error on the same page within an hour counts up on one row, 30 days kept, 2000 rows at most.

## Tests that need more than Node

`npm test` runs everything except the browser tests. Two of them mount the real app, and both need the browser harness installed first:

    npm install && npx playwright install chromium

- `tests/render-smoke.test.mjs` (part of `npm test`) mounts every main route in Chromium, signed out and with a mocked signed-in session. Without the harness or the Chromium binary it prints one line saying it did not run and marks itself skipped, so a machine that never installed them has no browser coverage, whatever the suite says.
- `npm run e2e` (`e2e/smoke.spec.mjs`) drives the deployed site or a local preview at `BASE_URL`.

So a launch checklist may only claim browser coverage for a machine where `npx playwright install chromium` has actually run.

## Load: what breaks first, and at what number

    npm run build
    npx vite preview --port 4173 &
    node scripts/load-pages.mjs --levels 10,25,50,100 --seconds 5

No dependencies. It keeps N requests in flight against four real routes and reports requests, failures, p50 and p95 per level, then states the highest clean throughput, the worst clean p95, and the first level that produced a failure.

Measured 2026-12-06 on this build, on one development machine against `vite preview` (so: this machine serving the built files, not Cloudflare, not a phone on 4G):

| concurrent | requests | failed | p50 | p95 | throughput |
| --- | --- | --- | --- | --- | --- |
| 10 | 3820 | 0 | 10 ms | 29 ms | 764/s |
| 25 | 6570 | 0 | 16 ms | 41 ms | 1314/s |
| 50 | 6547 | 0 | 34 ms | 72 ms | 1309/s |
| 100 | 6694 | 0 | 74 ms | 113 ms | 1339/s |

Nothing broke at 100 concurrent. That is a statement about static file serving on one machine, and the honest reading is that page loads will not be the ceiling: Cloudflare serves static assets with no request charge and no meaningful limit on the free plan, and Pages Functions bill against the Workers free quota of 100,000 requests a day (developers.cloudflare.com/workers/platform/pricing).

### The move path, measured

    SUPABASE_URL=... SUPABASE_ANON_KEY=... SUPABASE_ACCESS_TOKEN=... SUPABASE_PROJECT_REF=... \
      node scripts/load-moves.mjs --levels 5,15,40 --moves 6

It signs up two throwaway accounts, opens real games between them with the lobby's own endpoint, plays legal moves (chess.js) through `POST /api/move` - the same call the board makes, so the Cloudflare Function, its rate limiter and the database are all in the path - and deletes everything it created afterwards.

Measured 2026-12-06 against the live site, from one client address:

| concurrent games | moves | failed | p50 | p95 | moves/s |
| --- | --- | --- | --- | --- | --- |
| 5 | 30 | 0 | 878 ms | 982 ms | 5.5 |
| 15 | 90 | 8 | 878 ms | 1213 ms | 14.6 |
| 40 | 240 | 218 | 1001 ms | 1309 ms | 41.9 |

**What breaks first is the rate limiter, not the database.** `functions/api/_middleware.ts` caps `/api/move` at 120 requests a minute **per client address** (`src/lib/ratelimit.ts`, `API_RULES`), keyed as `ip|path`. From a single address the first refusals arrive at about 15 concurrent games, and at 40 concurrent games 210 of 240 moves came back `429 rate-limited`. No database error appeared at any level: the write path itself was never the thing that failed.

That matters for a room full of people: if a company's reviewers sit behind one office address, they share a single bucket of 120 moves a minute for everybody in the building, so the third or fourth simultaneous game starts getting refusals. The fix is to key the limiter on the signed-in user when there is one and fall back to the address, which is a change to a security control and needs the owner's agreement.

### After the fix: the same tests again

The limiter now counts a request against the signed-in person (`limiterKey` in `src/lib/ratelimit.ts`, used by `functions/api/_middleware.ts`); the numeric limits are unchanged, and a missing, expired or junk token still counts against the address. Verified live on 2026-12-06 after the deploy:

| what | before | after |
| --- | --- | --- |
| 15 concurrent games from one address | 8 of 90 moves refused (429) | 0 of 90 |
| 20 concurrent games from one address | 156 of 160 refused (429) | 0 of 120 |
| one signed-in user, 130 requests in a burst | refused past 120 | refused past 118 (12 of 130) |
| two signed-in users, 80 requests each, one address | the address bucket filled and refused | 160 of 160 served |

The last two rows are the point: many people behind one address no longer share a bucket, and the cap still bites for a single person, so nothing was loosened.

At 40 concurrent games driven by only two accounts (20 games each, about 720 moves a minute per account) 43 of 240 moves were still refused - all of them the per-user cap, which is 2 moves a second, far past anything a person does while playing one game. **Open:** a hundred *distinct* people behind one office address was not tested, because it needs about a hundred accounts; the per-person keying is what makes that case different from the measured one.

Two honest limits of these numbers: they come from one client address on one machine, so the absolute latencies include this network's distance to Cloudflare (roughly 0.9 s per move even at 5 games), and they do not measure many *different* addresses. The database ceiling itself is still unknown; the limiter refuses long before the database is stressed.

## CI: what the check proves, and what it does not

`.github/workflows/ci.yml` runs on every push to main: `npm install`, `npm test`, `npm run typecheck`, `npm run build`. That is the whole check; there is no browser step and no database step.

`npm test` is `node --test tests/*.test.mjs`. Do not change it to a bare `node --test`: that runs every file Node thinks is a test, anywhere in the repository, and Node counts `*-test.mjs` as one. On 2026-12-06 that executed `scripts/load-test.mjs`, a load generator that needs a server on port 4173, which CI never starts, so every push was red from `fa8c2ab` until `3e000c5` - seven commits in a row, none of them individually broken. The directory form `node --test tests/` does not work either: on Node 22.23.5 it treats the directory as a module and dies with `MODULE_NOT_FOUND`. The shell-expanded form above is the one that works, and `tests/test-discovery.test.mjs` fails if it changes, if a file under `scripts/` is named like a test, or if the suite loses files.

`npm run test:ci` runs the same suite in chunks (`scripts/run-test-chunks.mjs`). Files that start PGlite or a browser run one at a time, because four at once made green files fail depending on who else was running; a file that fails beside its neighbours is retried once on its own, and a file that only passes on that retry is printed by name rather than hidden.

The project's GitHub token cannot read Actions runs, check-runs or commit status - all three answer `403 Resource not accessible by personal access token` - so the conclusion of a run cannot be read through the API. What can be said, and how to say it:

- **Proven:** the workflow's own steps pass, in order, on a fresh clone of the exact commit, with each exit code named.
- **Not proven:** that the Actions run concluded green. Nobody can read that from here.
- **Observed:** no failure email in the owner's inbox as of a stated time. A failure emails within about two minutes; silence is weak evidence and only while the inbox is current.

Never write "CI green" on the strength of the steps alone. A green run sends no email, so silence plus passing steps is the strongest honest claim available, and it is weaker than the run's own conclusion.

## Test data: what the sweep removes, and what it cannot

`scripts/cleanup-test-data.mjs` deletes every test identity and the rows it produced, and prints the counts before and after. `--dry-run` executes the whole file and rolls it back, so a wrong column fails before anything is deleted.

The rule is a keep-list, not an email pattern. Exactly two accounts survive (`ahmadnawar012822@gmail.com`, `ahmadnawar012822+mostafa@gmail.com`, excluded by id) and every other account is deleted whatever its domain. Test accounts here were created on more than one domain (`naqla.c2@example.com`, `twodevice@naqla.test`), and an earlier version matched on one domain and silently missed the other group. One guard runs the other way: an account that is neither kept nor on a throwaway domain is left in place, named, and the run exits non-zero, because a person's real address must never be deleted by a sweep that cannot tell it apart from test data. The run also fails loudly if either kept account is missing afterwards, and it prints the email and id of every account it deleted.

One thing the sweep cannot touch: **storage objects**. Deleting them needs the service_role key or the database password, neither of which is handed out for this project. Measured 2026-12-06:

- `avatars`: 21 objects, 206,049 bytes. 20 of them belong to user ids that no longer exist in `auth.users` (leftovers of earlier test accounts); one is the owner's own avatar (`f05ace02-d4d6-4787-98c5-be54963e9de2/avatar-1796491672159.jpg`, 25,302 bytes) and must stay.
- `community`: 3 objects, 2,046,287 bytes, all under user ids that no longer exist.

So 23 orphaned objects holding 2,227,034 bytes (about 2.1 MB), and the owner's own avatar at 25,302 bytes: 2,252,336 bytes in the buckets altogether. They are bounded and harmless, and they are listed here on purpose - a reviewer who opens the buckets will see them, and this paragraph is why they are still there.

## The audit trail

`public.audit_log` is append-only in the database, not just by convention:

- `audit_log_no_delete` (BEFORE DELETE, row level) and `audit_log_no_truncate` (BEFORE TRUNCATE, statement level) raise on any attempt, for every role. Migration `docs/migrations/2026-12-06-audit-log-append-only.sql`, applied 2026-12-06; `tests/audit-log-append-only.test.mjs` proves a delete is refused, a truncate is refused, an insert still works, and that the documented escape hatch works.
- No function, trigger or policy deletes from it, and `authenticated` holds SELECT only. The only way in was the owner role, and on 2026-12-06 a cleanup script of ours used it to delete six rows (ids 278-281, 283, 284, tournament events from 07:36-07:58) before the statement was removed. Those rows are gone; the trigger is what stops the next one.
- Deleting a user does **not** delete its audit history: `audit_log_actor_id_fkey` is `ON DELETE SET NULL`, and the `audit_keep_actor` trigger copies the actor's email into `detail->>'actor_email'` when the row is written. That is why rows whose actor account is gone still name the account.
- Gaps in the `id` column are not deletions. A sequence is not rolled back with its transaction, so every aborted insert burns a number. Measured 2026-12-06: 303 inserts, 32 deletes, 219 rows, 84 missing ids - 32 + 52 aborted = 84. Read `n_tup_del` in `pg_stat_user_tables`, not the gaps.
- The one thing the trigger cannot stop is the owner disabling it. That is deliberate: a restore-from-backup needs one visible statement (`alter table public.audit_log disable trigger audit_log_no_delete`) rather than an ordinary DELETE that looks like any other write.

## Incident steps

1. Site broken after a deploy: Cloudflare Pages, Deployments, roll back to the last good one.
2. Abuse spike: tighten the numbers in `src/lib/ratelimit.ts`, or lower the Supabase Auth rate limits, then deploy.
3. Suspected leaked key: rotate it at the provider (Supabase, Cloudflare, GitHub, AI providers), update the Pages environment variable, redeploy. The anon key is public by design; the service-role key and tokens are not.
4. Data problem: stop writes if needed, take a backup of the current state, then decide. Never run destructive SQL against production without that backup and the owner's approval.
