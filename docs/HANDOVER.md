# Handover: نَقْلة (NAQLA)

Written 2026-12-06 for the audit. It is meant to be read in ten minutes by someone who has never
seen the project: what the product is, how it is built and deployed, what actually works, what
does not, and how to check any claim in it yourself. Every fact below names the file it came from.
Where a fact could not be established, the line says so instead of guessing.

Arabic edition, written against the same live system for the receiving company: `docs/handover-ar.md`.

---

## 1. What it is

نَقْلة is an Arabic-first chess site. Someone who has never moved a piece can start at the academy,
learn the board, the pieces and the rules in Egyptian Arabic with a board they move themselves, then
play real games against the computer or another person, solve puzzles with a rating that moves on
measured results, and afterwards get a coach review of the game that points at the moves that cost
them. Around that sit the social parts: profiles, friends, messages, a community feed, tournaments,
and a weekly arena that runs itself every Friday evening.

It is not a school: there are no teachers, no classes and no schedule, only lessons a person works
through at their own pace. It is not a federation or a rating authority: the numbers are the site's
own and mean nothing outside it. It is not a business: nothing is sold, there is no payment path in
the code, no ads, and no personal data beyond an email address, a display name and what a person
chooses to put on a profile (`docs/privacy-process.md`).

## 2. How it is built and deployed

- Repository: `github.com/nawar012822/naqla-chess`, branch `main` (`docs/architecture.md`).
- Application: React 19 + Vite + TypeScript, `chess.js` for legality, Stockfish 19 (lite, single
  threaded, browser) for game review (`package.json`, `docs/architecture.md`).
- Host: Cloudflare Pages, project `naqla-chess-test`, served at
  `https://naqla-chess-test.pages.dev`. It is the only host. The Vercel configuration was deleted on
  2026-12-06 (`docs/operations.md`, `docs/external-services.md`).
- API routes: Cloudflare Pages Functions under `functions/api` (`coach`, `move`, `push`), sharing
  logic with `src/features/*/server.ts` (`docs/notifications.md`, `docs/coach-providers.md`).
- Database, auth, realtime, storage: Supabase free project `kitkcnprrplukogmyddk`
  (`docs/operations.md`).
- Deploy: a push to `main` is built and deployed by Cloudflare Pages; the build command is
  `npm run build`. Rollback is Cloudflare Pages → Deployments → pick the last good one
  (`docs/operations.md`).
- Secrets live in Cloudflare Pages → project `naqla-chess-test` → Settings → Environment variables,
  as encrypted values for Production: `SUPABASE_*`, `PUSH_SECRET`, `VAPID_*`, and the coach
  provider keys (`docs/notifications.md`, `docs/coach-providers.md`). The Supabase service-role key
  is not used by the site at all. The GitHub token used for pushing is held by the agent tooling,
  not by the repository. No secret value appears in this document, in the repository, or in the
  browser bundle (`tests/secret-scan.test.mjs`).

## 3. What works today

Each line was proven against the deployed site or by a test that runs in the suite. "Live" means
observed on `naqla-chess-test.pages.dev` on 2026-12-06.

**Academy**
- Fifteen named learning paths, 44 lessons across five levels, each lesson with an explanation, a
  board and a practice position the app checks with `chess.js`. Live: paths and lesson cards render
  in Arabic at 390px (`src/content/paths.ts`, `tests/paths.test.mjs`).
- Placement quizzes per level and a hard gate: a level opens only by finishing its lessons or
  passing its quiz (`tests/unlock.test.mjs`, `docs/roadmap.md`).
- Daily challenge with a streak; its puzzle is now pinned by a frozen rotation, so unpublishing a
  puzzle cannot change today's position (`src/content/daily-rotation.ts`, `tests/puzzles.test.mjs`).
  Live: the daily card reads "كش مات · 728".

**Puzzles**
- 179 published puzzles out of 188 authored, five themes, rating-driven levels, hints, solution
  reveal, attempt history and a review box (`docs/roadmap.md`, `tests/puzzles.test.mjs`).
- The rating is measured, not cosmetic: signed out it is local, signed in a database function
  computes it (`src/features/puzzles/progress.ts`, `docs/roadmap.md`).
- A wrong attempt costs rating once per puzzle per visit; retries in the same visit cost nothing
  (commit `4895dab`, `tests/puzzles.test.mjs`). Live: 732 → 712 (-20) → 712 → 712 on a real
  three-try run.

**Play**
- Computer games with real engine strength levels, online games with real clocks, move validation
  on the server, resignation, draw offers and takebacks (`docs/architecture.md`,
  `tests/submit-move.test.mjs`, `tests/game-clock.test.mjs`).
- Live: a full computer game played to mate at 390px, and online matchmaking through a real
  challenge.

**Coach review**
- Stored review for a finished game: depth, accuracy, blunders/mistakes/inaccuracies, move list,
  an explanation per mistake through a pluggable provider chain, and a share draft for the community
  (`docs/coach-providers.md`, `src/components/StoredReviewView.tsx`).
- Live: review for game `ff14e088-…` with 94 plies at depth 13, four blunders, five mistakes and
  twelve inaccuracies; a second account opening the same review is refused with "مفيش مباراة بالرقم
  ده في حسابك." and zero review nodes in the DOM.

**Community, friends, messages, notifications**
- Profiles, public profile pages, follows, friends, direct messages, a feed with comments and
  reactions, reports and moderation (`docs/social-*.sql`, `docs/support-moderation.md`).
- Notifications with per-category preferences and Web Push (`docs/notifications.md`).
- Live: a community post with an image, a comment, a reaction and a report through the real UI.

**Tournaments and the weekly arena**
- Real tournaments with registration, rounds, pairings, results, standings and organizer tools
  (`docs/migrations/2026-12-05-tournaments*.sql`).
- The weekly arena creates itself: `ensure_weekly_arena()` runs daily through `pg_cron` and inserts
  the next one when it is missing (`docs/migrations/2026-12-06-weekly-arena.sql`). Its slot is two
  constants at the top of that function: `v_weekday := 5` (Friday, ISO day numbering) and
  `v_hour := 21`, Cairo time. It is created under the owner's account
  (`f05ace02-…`, `ahmadnawar012822@gmail.com`) because `tournaments.created_by` is required and the
  round generator runs as the creator. **If that account is deleted or loses its role, the daily job
  cannot insert the next arena and existing arenas cannot generate rounds.** Transfer the
  tournaments to another organizer account before removing it (`docs/launch-checklist.md`, "Weekly
  arena ownership").

**Interface**
- Arabic-first with nine more languages, right-to-left layout, board and piece themes, text size,
  dark mode (`docs/architecture.md`).
- Dates name their month everywhere, so Arabic cannot reorder a numeric date (`cc8f272`,
  `tests/i18n-date.test.mjs`).
- Accessibility work: skip links, focus states, ARIA roles on boards and dialogs
  (`docs/launch-checklist.md`).

**Accounts and safety**
- Sign-up, sign-in, password reset, session list, account deletion that removes the profile and its
  rows; row-level security on every table (`docs/accounts.md`, `docs/rls-check.sql`).
- Rate limiting per signed-in person, with the IP fallback (`src/lib/ratelimit.ts`,
  `functions/api/_middleware.ts`).
- Admin surfaces for content overrides, achievements, reports and accounts, with an audit trail
  (`docs/migrations/*admin*.sql`).

## 4. What does not work, or is not built

- **Email is capped at 2 messages an hour for the whole project** because Supabase's built-in mailer
  is the only sender (`rate_limit_email_sent` = 2) and the Management API refuses to raise it
  without custom SMTP. It is invisible while `mailer_autoconfirm` is on, and it bites the moment
  confirmation is turned on or three people reset a password in one hour
  (`docs/launch-checklist.md`).
- **Backups do not include logins or images.** `auth.users` and storage objects are outside the
  export: today 21 avatars and 3 community images, and 24 objects in total that no longer belong to
  a row. They cannot be deleted with what the site holds, because deleting storage objects needs the
  service-role key, which is deliberately not used by the site (`docs/operations.md`,
  `docs/launch-checklist.md`).
- **The puzzle bank is thin and one-sided**: 188 authored, 179 published, and every puzzle is
  solvable only by White, so a player who thinks as Black has nothing. A bounded CC0 import from
  lichess was scoped and agreed as a next-week item and is not started (`docs/roadmap.md`,
  `docs/puzzle-sources.md`).
- **Community posts have no editor**: a post is plain text plus an image, with no drafts and no rich
  text. No kid mode, and no video anywhere. (Recorded by the community track; not established from
  a doc.)
- **CI status cannot be read.** The GitHub token this repository pushes with returns 403 "Resource
  not accessible by personal access token" on `/actions/runs`, `/commits/{sha}/status` and
  `/commits/{sha}/check-runs`, and the repository is private, so unauthenticated reads are 404. A
  green run sends no email, so a red one is only visible in the Actions tab. The evidence used in
  place of it is in section 5.
- **The Arabic display face is not final.** The interface loads Cairo and DM Sans from Google Fonts
  on every page load, which is a third-party request and a privacy item; self-hosting is the planned
  fix (`docs/external-services.md`, `docs/launch-checklist.md`).
- **No custom domain yet**, so SEO, redirects and share previews all still point at the pages.dev
  host (`docs/launch-checklist.md`).
- **Commit authorship in the history is not his.** 28 commits carry a `naqla.local` address and 184
  carry an agent address; the plan and its freeze window are in `docs/launch-checklist.md` under
  "Post-handover: commit authorship". Not rewritten, on purpose, on handover day.
- **No uptime check and no alerting**; failures are found by a person looking (`docs/roadmap.md`,
  `docs/launch-checklist.md`).

## 5. How to check it

```
npm install
npm test          # the unit and integration suite, 69 test files
npm run typecheck # tsc --noEmit
npm run build     # the production bundle, exactly what Cloudflare builds
```

Those four commands are the whole of `.github/workflows/ci.yml`, in that order, so running them on a
commit reproduces the workflow. Because the Actions API is unreadable with the available token (see
section 4), a local run of exactly these steps is the evidence that a commit is green. On 2026-12-06
at commit `7d25ca7`: `npm install` exit 0, `npm run typecheck` exit 0, `npm run build` exit 0,
`npm run test:ci` exit 0 with 440 tests passing and none failing across 69 test files. The suite is
larger than one sandbox command may run, so `npm run test:ci` (`scripts/run-test-chunks.mjs`) runs
the same files in seven chunks, each exit 0. `tests/render-smoke.test.mjs` needs Playwright's browsers and skips cleanly
where they are not installed, which is the case in the agent sandbox.

Other checks worth knowing:
- `npm run rls-live` exercises row-level security against the live database (`docs/operations.md`).
- `npm run e2e` drives the deployed site or a local preview at `BASE_URL`.
- `npm run backup` then `npm run restore-check` prove a backup can be restored
  (`docs/operations.md`).

## 6. The weekly arena, in one place

- Created by `public.ensure_weekly_arena()` in
  `docs/migrations/2026-12-06-weekly-arena.sql`, called daily by the `pg_cron` job `weekly-arena`.
- Its day and hour are the two constants at the top of that function: `v_weekday` (ISO: 1 Monday …
  5 Friday, 7 Sunday) and `v_hour`, in Cairo time.
- The organizer is the owner's account, `f05ace02-d4d6-4787-98c5-be54963e9de2`
  (`ahmadnawar012822@gmail.com`). Tournaments require a creator, and rounds are generated as the
  creator, so deleting that account or removing its role stops the arena from being created and stops
  rounds on the ones that exist. Transfer ownership first (`docs/launch-checklist.md`).

## 7. Not established

- Whether the CI workflow has ever been green on the current `main`: not established, the Actions
  API is unreadable (section 4).
- The provenance of lesson text and sticker art: `docs/launch-checklist.md` records it as
  "not verified".
- Retention and response-time targets, and a real contact address: blocked on the owner
  (`docs/launch-checklist.md`, "Blocked on the owner").
- The exact count of storage objects at the moment of handover: 24 was the count on 2026-12-06 in
  `docs/launch-checklist.md`; nothing re-counted it since.
