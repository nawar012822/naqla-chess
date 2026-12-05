# Operations runbook

Everything here uses free tools. Nothing in it needs a paid plan.

## Where things run

| Part | Where | Notes |
| --- | --- | --- |
| Site and `/api/*` functions | Cloudflare Pages, project `naqla-chess-test` | Deployed from `main` by the build track. |
| Database, auth, realtime | Supabase free project `kitkcnprrplukogmyddk` | The free plan has **no automatic backups**. Use the scripts below. |
| Backup host for the site | Vercel (`vercel.json` keeps the same headers) | |

## Security headers and limits

- `public/_headers` sets the CSP, `X-Frame-Options`, HSTS, COOP, `Permissions-Policy`, `Referrer-Policy` and cache rules on Cloudflare Pages. `vercel.json` carries the same set for Vercel. Change both together. `tests/headers.test.mjs` guards the important parts.
- If a new feature loads something from another origin (images, fonts, an API), add that origin to the matching CSP directive, or the browser blocks it. Check the console for `Content Security Policy` errors after every such change.
- `functions/api/_middleware.ts` limits each client address per `/api` path (coach 20/min, move 120/min, push 60/min, others 60/min) and refuses bodies over 64 KB. Counters live in memory per Cloudflare isolate, so this is a brake on bursts, not an exact quota.
- Sign-in, sign-up, OTP and token limits are enforced by Supabase Auth for every client (Authentication, Rate Limits). The email-sending limit is low (2 per hour) until custom SMTP is set up.
- Password minimum is 8 characters (Supabase Auth setting and the forms).

## Backups

Run from a trusted machine, not from CI logs:

    SUPABASE_ACCESS_TOKEN=<token with database read> SUPABASE_PROJECT_REF=kitkcnprrplukogmyddk npm run backup

It reads every public table and writes `backups/<timestamp>/` with `schema.json`, `policies.json`, `functions.json`, `data/<table>.json` and `manifest.json` (row counts and sha256 per file). `push_config` (a secret) is never written. The folder is git-ignored. It holds personal data: keep it private, never commit it, never put it on a public link.

Not included: `auth.users` (emails, password hashes) and storage files (profile pictures). For a complete dump, use the Supabase connection string (Project Settings, Database) with `pg_dump`:

    pg_dump "$DATABASE_URL" --schema=public --schema=auth --no-owner -Fc -f naqla-full.dump

Keep the connection string out of chat, the repo and shell history.

Suggested rhythm: one backup before every database migration, and a weekly one while the site is in use. Keep the last 4.

## Restore check (safe, never touches production)

    npm run restore-check -- backups/<timestamp>

It builds an empty in-memory Postgres (PGlite, runs locally), recreates every table, loads every file, then compares each table's row count and each file's checksum with the manifest. It exits non-zero on any mismatch. Run it right after each backup: a backup that was never restored is not a backup.

Last verified: 2026-12-05, 46 tables, 360 rows, all counts and checksums matched.

### Restoring for real

Only with the owner's approval, and only into a new or emptied project, never over live data without a fresh backup of the live data first.

1. Make a fresh backup of the current state.
2. Create the schema from the SQL files in `docs/` (and `docs/sql`, `docs/migrations`) in order, or from a `pg_dump` custom dump with `pg_restore`.
3. Load the rows: for each `data/<table>.json`, `insert into public.<table> select * from jsonb_populate_recordset(null::public.<table>, '<file contents>'::jsonb)`.
4. Re-create auth users from the full dump (the JSON backup has no auth data), then compare counts with `manifest.json`.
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

## Incident steps

1. Site broken after a deploy: Cloudflare Pages, Deployments, roll back to the last good one.
2. Abuse spike: tighten the numbers in `src/lib/ratelimit.ts`, or lower the Supabase Auth rate limits, then deploy.
3. Suspected leaked key: rotate it at the provider (Supabase, Cloudflare, GitHub, AI providers), update the Pages environment variable, redeploy. The anon key is public by design; the service-role key and tokens are not.
4. Data problem: stop writes if needed, take a backup of the current state, then decide. Never run destructive SQL against production without that backup and the owner's approval.
