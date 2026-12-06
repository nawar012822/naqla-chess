# How a change reaches production

This describes what happens today, not what should happen one day. Where the process is weak it
says so, because a policy that describes an aspiration is worse than none: the next person will
follow it and be surprised.

## The path, in order

1. **A branch.** Nobody works on `main`. Each change is made on a branch, and the branch is rebased
   on `origin/main` immediately before it is pushed, so the commit that lands sits on the code it
   was tested against.
2. **Before pushing:** `npm run build` (which runs `tsc -b` and the Vite production build) and
   `npm test` (the whole suite) both green on that exact tree. A rebase that pulls in new commits
   means running both again. `main` is never force-pushed, and no secret is ever committed - the
   suite has a test that scans for the project's key shapes.
3. **The push to `main`.** `.github/workflows/ci.yml` then runs `npm install`, `npm test`,
   `npm run typecheck` and `npm run build` on GitHub. This is a check, not a gate: it runs *after*
   the commit is already on `main`, and nothing blocks on it.
4. **The deploy.** A push to `main` is built and deployed by Cloudflare Pages (project
   `naqla-chess-test`, build command `npm run build`, output `dist`) to
   `https://naqla-chess-test.pages.dev`. That is the only host. There is no staging environment:
   the site a reviewer opens is the site the change lands on.
5. **After the deploy:** the paths the change touches are checked on the live site, by hand, with
   `scripts/health-check.mjs` (database, auth, an API route, the page itself) and, for anything on
   the write path, `scripts/load-moves.mjs`. A change that cannot be checked that way is described
   in the handover as unverified rather than assumed good.

## Who can do what

| Action | Who |
| --- | --- |
| Push to `main`, which deploys | Anyone holding the repository token: the owner, and the agent tooling he runs |
| Roll back a deploy, change environment variables, edit the Pages project | Only the owner, in the Cloudflare dashboard |
| Apply a database change | Only with the Supabase management token, which the agent tooling holds and the site itself never has |
| Change the CI workflow | Only the owner: the repository token in use has no `workflow` scope, so a workflow edit is rejected on push |

There is no separate approver for an ordinary code change today. That is a real weakness of a
one-person project, not a design: the same person writes, tests and ships. The compensating
control is that every change is a separate commit with its own test, and the suite plus a live
check run before it lands.

## Database changes

There is no migration framework. A schema change is a SQL file in `docs/` (for example
`docs/migration-dm-realtime.sql`), applied by hand against the project. The rules around it:

- **Take a backup first** if the change deletes or rewrites data: `npm run backup`, which writes a
  timestamped copy under `backups/` and checks that it restores (`scripts/backup.mjs`,
  `scripts/restore-check.mjs`).
- **Additive by default.** Add a column or a table, backfill, and only then remove the old shape in
  a later change. A migration that drops something cannot be undone by rolling the code back.
- **Nothing destructive against production without a backup and the owner's explicit approval.**
  This is the rule that has actually been followed, including for the test-data sweep
  (`scripts/cleanup-test-data.mjs`, which runs a rollback dry run before it deletes anything).

## Rollback

- **Code:** Cloudflare Pages → Deployments → the last good deployment → roll back. It is instant,
  and it does not touch the database.
- **Database:** restore from the most recent backup under `backups/` with
  `scripts/restore-check.mjs` first to prove the dump is readable, then apply it. This is manual and
  takes minutes, not seconds. The free Supabase plan has no automatic backups, so the backup is
  only as fresh as the last time someone ran it - the handover says so plainly.
- **A migration that is not backward compatible cannot be rolled back this way.** That is why the
  additive rule above exists.

## What this process does not give you

- No staging environment and no blue-green switch: a bad deploy is live until it is rolled back.
- No review gate and no required approval before `main`.
- No readable CI verdict: the repository token is refused on Actions runs, check-runs and commit
  status (`403 Resource not accessible by personal access token`), so the conclusion of a run can
  only be inferred from the failure email the owner receives, and a green run sends no email at all.
  What is proven instead is the workflow's own steps, run on a fresh clone of the exact commit with
  each exit code named (`docs/operations.md`, "CI: what the check proves, and what it does not").
- No automated alerting: the health check runs when someone runs it.
