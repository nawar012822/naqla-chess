# Launch readiness (spec section 20)

Status as of 2026-12-06 06:15, main at 8742eff. Strict reading: a line is **done** only when it was checked on the live site or the live database. Locally tested only counts as **partial**. **blocked** names who or what is needed. **open** is work nobody has done yet.

**Verdict: not ready for a full launch, and the gap is smaller than yesterday.** Since the last version: a production backup was restored and spot-checked against live data, a health check exists and is tested in both directions, the move path has been measured under load, and the rate limiter no longer makes everyone in one building share a bucket. What is still missing is the same three things: nothing runs the backup or the health check on a schedule, there is no alert when the site goes down, and no browser or phone matrix beyond headless Chromium.

### Verified today, watched working, with evidence

- Production backup restored into a scratch database: 52 tables, 1032 rows, every row count and checksum matched, and four real profiles, three tournaments and the puzzle count (403) were compared against live and agreed.
- The health check passes on the live site and fails with named lines on a deliberately broken copy (500 route, 404 asset, missing security policy).
- Every main route renders in Chromium, signed out and with a mocked signed-in session: 11 routes, no thrown error, no console error.
- The move path under load: 20 concurrent games from one address, 120 moves, 0 refused. Before the limiter fix the same test refused 156 of 160.
- The limiter still refuses one person above 120 moves a minute (118 served, 12 refused out of 130).
- Full suite green, 361 tests across both halves, plus a build with typecheck.

## 1. Backup and restore

| Criterion | Status | Evidence or blocker |
| --- | --- | --- |
| Periodic backups of the database | partial | `npm run backup` exports 52 tables read-only with a checksum manifest, and one command takes and verifies a backup (`docs/operations.md`). Run by hand today against the live project. Nothing runs it on a schedule, and a backup on one machine is not disaster recovery. Open: where backups live, and whether to pay for Supabase's own daily backups - owner's decision. |
| Backups of important files | open | Not in the export: `auth.users` (14 accounts today, mostly test accounts being cleaned up, plus the owner's) and storage objects (21 avatars, 3 community images). A database loss means every login is gone and every image with it, and people register again. Said in those words in `docs/operations.md`. |
| Schedule and retention defined | partial | Proposed in `docs/operations.md` (before every migration, weekly, keep 4) and `docs/privacy-process.md` (30 days). Owner has not confirmed. |
| Backups protected from unauthorized access | partial | Output goes to a git-ignored folder, never uploaded. No encrypted offsite storage exists. |
| Restore actually tested | partial | `npm run restore-check` restores into a scratch in-memory Postgres and compares row counts and checksums. Verified 2026-12-06 against production: 52 tables, 1032 rows, all counts and checksums matched, and a spot check of four profiles, three tournaments and the puzzle count agreed with live. It restores data only, not foreign keys, defaults or policies, and not into a real Supabase project. No full `pg_dump` rehearsal: that needs the database password, and we are not asking for it. |
| Recovery steps documented | done | `docs/operations.md` (backup, restore check, real restore steps, incident steps). The real-restore steps have not been run. |
| A backup is not counted until restored | done | `restore-check` fails on any mismatch; a tampered file test exists. |

## 2. Privacy and legal

| Criterion | Status | Evidence or blocker |
| --- | --- | --- |
| Privacy policy and terms exist | partial | Pages `/privacy` and `/terms` exist and render on the live site. Wording has not had a legal review. |
| What is collected, why, public vs private | partial | `docs/privacy-process.md` describes it. Profile privacy settings exist; `public_profile` honors them (read in the database). The in-app policy text was not compared line by line with the system. |
| Account and data deletion | partial | Settings has delete-my-account (`delete_own_account`). I did not run it live. Backups keep deleted data until removed. |
| Way to report privacy violations or abuse | partial | In-app report form and a reports queue exist; the contact route is "the GitHub project page", which is weak for a public site. Open: a real contact address. |
| Legal review for the target markets | open | Owner decision, not started. |
| No unneeded data collected | partial | Reviewed in `docs/privacy-process.md`. Google Fonts is loaded from Google (third-party request); self-hosting removes it. |

## 3. Monitoring and operations

| Criterion | Status | Evidence or blocker |
| --- | --- | --- |
| Log important technical errors | done | Browser errors go to `client_errors` (no personal data). Verified live end to end on 2026-12-05 with a real browser error; admin read verified. No Admin page tab shows them yet. Server-side errors rely on Cloudflare and Supabase logs. |
| Watch site and database availability | partial | `node scripts/health-check.mjs` checks six things and exits non-zero with a line naming what broke; tested against the live site and against a deliberately broken copy. Nothing runs it automatically: no Cloudflare credential, no GitHub token with the workflow scope, so today a person has to run it. **blocked:** either an uptime service account (owner) or a runner we control. |
| Watch auth errors and live play errors | open | Only the dashboards' logs. No alerts. |
| Alerts when a key service is down | open | None configured. The check exists and is honest; the alerting around it does not exist. |
| No passwords, keys or secrets in logs | partial | The reporter sends no secrets. `npm run scan:secrets` (`scripts/secret-scan.mjs --history`) covers 312 commits and the tree: no key patterns, and the pattern set is itself tested against a known-positive fixture. Provider logs were not inspected. |
| Clear way to diagnose and fix outages | done | `docs/operations.md` incident steps. Not exercised in a real incident. |

## 4. Performance and load

| Criterion | Status | Evidence or blocker |
| --- | --- | --- |
| Concurrent use, many active games, page timings, server and DB response times, limits, bottlenecks, scaling plan | partial | Measured 2026-12-06, both paths, numbers in `docs/operations.md`. Pages: 1339 requests a second at 100 concurrent on one machine, nothing failed. Moves through `/api/move`: 20 concurrent games, 120 moves, 0 refused, p50 ~0.9 s per move from this network. The first ceiling found was the rate limiter keying on the client address (everyone in one building sharing a bucket); fixed and re-measured the same day. Still open: a hundred *distinct* people behind one address, and the database ceiling itself, which nothing has reached. The limiter is per Cloudflare isolate and is not a quota. |

## 5. Search engines and sharing

| Criterion | Status | Evidence or blocker |
| --- | --- | --- |
| Titles and descriptions per page | done | Set per route (`src/lib/seo.ts`); not re-checked live for every route. |
| Sitemap and robots.txt | partial | Now generated at build time from `src/lib/site.ts` (`scripts/site-url.mjs`), and the build fails if any other hostname appears in `dist`. Verified in `dist`: canonical link, `og:url`, `og:image`, `robots.txt` and all 15 sitemap entries name `https://naqla-chess-test.pages.dev`. Locally verified; the live copies update with the next deploy. A custom domain is one line in `src/lib/site.ts` plus DNS. |
| Link previews | partial | Open Graph and Twitter tags exist, the image is the app icon, `og:url` is the Cloudflare Pages host. No real share card. |
| Share public profiles and games within privacy settings | partial | Public profile pages respect privacy settings. Public game sharing was not verified. |
| No private content for search engines | partial | Non-public routes get `noindex` set by script at runtime. Crawlers that do not run scripts see the default tags. `robots.txt` does not disallow private paths. |

## 6. Phone and installation

| Criterion | Status | Evidence or blocker |
| --- | --- | --- |
| Installable PWA, icons, launch screen | partial | Manifest with 192/512/maskable icons and `apple-touch-icon` exist. Install flow not tested on a real phone. |
| Phone behavior tested | partial | Playwright smoke suite at 320 and 390 wide (17 public pages, no errors, no sideways scroll) passed on the live site. Headless Chromium only. No real phone, no Safari, no desktop browser matrix. |
| No sensitive data stored locally | partial | Local storage holds language, theme, board style, review summaries (`SECURITY.md`). Supabase session lives in browser storage as usual. Not audited line by line. |
| What works offline vs needs internet | partial | Documented in `SECURITY.md` (shell cached, engine not cached). No user-facing statement. |

## 7. External services and costs

| Criterion | Status | Evidence or blocker |
| --- | --- | --- |
| List of services, role, cost, free limits | partial | `docs/external-services.md` lists them. Free-plan limits were not verified today and are marked so. |
| Single-provider risk | partial | Listed per service. The coach already uses a provider chain. |
| No paid plan without approval | done | Nothing paid was enabled by this track. Owner statement is the rule in force. |
| Provider can be swapped | partial | Coach providers are pluggable (`docs/coach-providers.md`). Hosting runs on Cloudflare Pages, which is the only host. Supabase is not swappable without work. |

## 8. Licenses

| Criterion | Status | Evidence or blocker |
| --- | --- | --- |
| Stockfish license obeyed | partial | `THIRD_PARTY_NOTICES.md`, `COPYING-Stockfish.txt`, `/licenses` page, unmodified engine files. The note itself says to review the GPL implications of bundling; not reviewed by a lawyer. |
| Libraries reviewed | open | No formal license review of dependencies was done. `npm audit` shows 0 vulnerabilities (a different thing). |
| Sources of puzzles, lessons, images, fonts documented | partial | `docs/puzzle-sources.md` exists; fonts link their licenses; lessons and sticker art provenance not verified. |
| License notices page | done | `/licenses` renders on the live site. |

## 9. Abuse prevention

| Criterion | Status | Evidence or blocker |
| --- | --- | --- |
| Rate limits | done | Verified live: 429 under burst on `/api/*`, 413 oversized body. Since 2026-12-06 a signed-in request is counted against the person and an anonymous one against the address, so a room of people behind one office address no longer shares one bucket; the numeric limits are unchanged and a junk token still counts against the address. Per isolate, best effort. Friend requests (20 pending, 100 a day) and challenges (20 an hour) are limited in the database. |
| Protect sign-up and sign-in | partial | Supabase Auth limits on; password minimum 8 verified live. No captcha. **blocked:** Turnstile needs the owner's Cloudflare action. Email confirmation is still OFF (owner action; see the note under this table). |
| Limit spam messages and invites | partial | Limits above, friends-only direct messages, blocks. The friend-request bypass found today is fixed (see security pass). Message-rate limits on chat were not verified. |
| Block and report tools | done | Present; blocked-pair rules enforced in the database. |
| Moderation decisions and penalties documented | partial | `docs/support-moderation.md` (process proposed, targets not confirmed). Audit log records staff actions. |
| Appeals | open | Process written; no in-app way to appeal. |
| No final penalty from one weak cheat signal | n/a for now | No automated cheat detection or automatic penalty was found, but the code was not exhaustively reviewed. |


**Email confirmation: what changes the day it is switched on.** It is one
dashboard setting (Authentication, Providers, Email, "Confirm email"). Nothing in
the app needs to change: `signUp` already returns `needsEmailConfirmation` when
Supabase hands back no session, and the account panel already shows the "check
your email" notice with a resend button (`src/features/auth/useAuth.ts`,
`src/components/AccountPanel.tsx`). A new player cannot sign in until they click
the link. Existing accounts are not affected: all 6 accounts in the live
project are already confirmed, so nobody is locked out. The real cost is email
delivery: Supabase's built-in sender is rate limited to a few messages an hour,
so a public sign-up day would hit "email rate limit exceeded" until the owner
connects a real SMTP provider. Switch it on together with SMTP and Turnstile,
before opening sign-up, not after.

## 10. Releases and maintenance

| Criterion | Status | Evidence or blocker |
| --- | --- | --- |
| Update policy | open | Not written. |
| Track dependency vulnerabilities | partial | `npm audit` 0 vulnerabilities (2026-12-05). Not automated. |
| Test updates before release | partial | CI runs tests, typecheck and build on every push. 361 tests on main, including a render smoke test that mounts all 11 main routes in Chromium (it skips, with one line saying why, where the browser is not installed) and a test that keeps the health check honest. CI does not install Chromium yet, so CI is green and blind on browser coverage: **blocked** on the GitHub token's workflow scope, the patch is written and waiting. |
| Rollback plan | partial | Cloudflare Pages rollback described in `docs/operations.md`. Never exercised. |
| Setup documented | partial | `README.md`, `docs/operations.md`, `docs/accounts.md`, `docs/architecture.md`. Env variable list for Pages not consolidated. |
| Developer and admin guide | partial | Process docs exist; no admin user guide. |
| Weekly arena ownership | done | The weekly arena (ensure_weekly_arena, cron job "weekly-arena") is created under the owner's account, ahmadnawar012822@gmail.com (f05ace02-d4d6-4787-98c5-be54963e9de2), because tournaments.created_by is required and the round generator runs as the creator. If that account is deleted or loses its role, the daily job cannot insert the next arena and no arena will appear; existing arenas would also fail to generate rounds. Transfer the tournaments to another organizer account before removing it. The slot is two constants at the top of the function: v_weekday and v_hour, Cairo time. |
| Arabic-Indic decimals in copy | done | The UI font has no glyph for U+066B ARABIC DECIMAL SEPARATOR: it renders as nothing, so "٠٫٥" reads as "٠٥", and a trailing period on an RTL line floats to the left end. Any Arabic-Indic decimal must use a plain point (U+002E) and must not leave a period at the end of the line. Fixed for the tournament scoring rule in 28aaf0c. |
| Tournament board play path | partial | A player opens their pairing's board with العب (start_pairing_game creates one game per pairing, unrated, from the tournament's time control; opening it again returns the same game). The finished game settles the pairing through the trigger online_game_settle_pairing, so the result is confirmed without anyone typing a score; the manual buttons stay as a fallback for games played off-site. Proven on the test project 2026-12-06 with two accounts at 390px: open, reopen, resign, pairing 0-1 مؤكدة, standings moved. **Needs two migrations applied at deploy**: `docs/migrations/2026-12-06-tournament-pairing-game.sql` and `docs/migrations/2026-12-06-tournament-detail-game-link.sql`. |
| Community topics | partial | The feed is organised by five topics (general, games, analysis, beginners, tournaments) on `posts.topic`, with a chip row whose counts come from `community_topics()` and a per-topic empty state. Proven at 390px Arabic on the test project 2026-12-06: the strip scrolls inside itself and the page never scrolls sideways, counts moved 1 -> 2 when a post was added, and the empty topic's action opens the composer in that topic. **Needs `docs/migrations/2026-12-06-community-topics.sql` applied at deploy**; without it the feed RPC is unchanged and the page still works, with the chips hidden by the missing counts. |
| Periodic performance and security review | open | Today's security pass is the first. |

### Database migrations applied by hand (notifications and messages)

All of these are additive and safe to re-run; each is applied to the live project already.

| File | What it does | Watch out for |
| --- | --- | --- |
| `docs/migration-notifications.sql` | Notification tables, kinds, preferences, the emit/notify functions | Re-running widens the kind list; it never drops a kind. |
| `docs/migration-push.sql` | Web Push: subscriptions, the private config row, the trigger that calls the push endpoint | The endpoint URL lives in `push_config`; changing host means one update, not a redeploy. |
| `docs/migration-dm-notification-prefs.sql` | A direct message no longer creates a notification for someone who muted notifications or switched the social category off | `docs/social-dm-schema.sql` still carries the older body of `dm_send`. If that file is re-applied, this fix is silently reverted: adopt the same body there. |
| `docs/migration-dm-realtime.sql` | Adds `dm_messages` and `dm_threads` to the realtime publication so a message arrives without a reload | The participant SELECT policies were already there; only the publication was missing. |

Note on the generated catalogs: the six notification titles (`friend_request`, `comment`, `reaction`, `message`, `lesson_unlocked`, `achievement`) were hand-corrected in fr, es, de, pt, ru, tr, ur and id to drop the leading word for "new", because the unread card already prints "جديد ·" in front of the title. Running `scripts/translate-catalog.mjs` again is safe and will keep them right, because the English titles no longer carry the word; do not hand-edit them back.

## 11. Launch decision

| Gate | Status |
| --- | --- |
| Core function tests | partial: 251 unit tests, e2e smoke suite (8 tests) passed on live; no full regression pass |
| Accounts and permissions tests | partial: signed-out probe of 46+ tables, 33 admin and moderator functions refused for signed-out and non-staff accounts (live, 2026-12-05); four privilege holes found and fixed today. The suite is not in CI yet (blocked) |
| Live match tests | partial: other tracks verified live two-account games; no soak or load test |
| Backup and restore verified | partial: data round trip yes, full restore rehearsal blocked on the connection string |
| Privacy and security policies verified | partial: see sections 2 and the security pass; no legal review |
| Phone and desktop tested | partial: headless only |
| External services and costs checked | partial: list written, limits not verified |
| Failures can be monitored and handled | partial: browser error log live; no uptime check, no alerts |

### Blocked on the owner

1. GitHub token with the `workflow` scope (and Actions read) for the CI jobs in `docs/ci/ci.yml.proposed`, and for the one-line Chromium install step in `.github/workflows/ci.yml`.
2. Cloudflare Turnstile widget (optional but recommended before opening sign-up).
3. Turn email confirmation back on, with free SMTP (Brevo or similar).
   Until then every auth email goes out through Supabase's built-in mailer, which is capped at
   2 messages an hour for the whole project (`rate_limit_email_sent` = 2) and cannot be raised:
   the Management API refuses with "Custom SMTP required to configure SMTP_SENDER_NAME or
   RATE_LIMIT_EMAIL_SENT. Missing SMTP_ADMIN_EMAIL, SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS
   fields." That cap is invisible while `mailer_autoconfirm` is on, because signup then sends
   nothing; it bites the moment confirmation is on or more than two people ask for a password
   reset in the same hour. Upgrade path, in order: a verified sending domain on a free SMTP
   provider (Resend 3k/month, Brevo 300/day, Mailgun free trial) entered in Supabase Auth ->
   Emails -> SMTP settings with the provider's own credentials, then raise
   `rate_limit_email_sent` to something like 30. Nothing in the app code changes: signup,
   confirmation resend and password reset already go through Supabase Auth.
4. Final domain (SEO, redirects, share previews all depend on it).
5. Confirm the proposed retention and response-time targets, and a real contact address.
6. A free uptime service account for availability alerts, or a runner we control.
7. Where backups live and whether to pay for Supabase's daily backups.
8. The rate limiter now counts people rather than addresses; if a per-person cap of 120 moves a minute is too tight for a tournament format, that is a decision, not a bug.

### Post-handover: commit authorship

Every commit made before 2026-12-06 carries an address that is not his. Counted over all 446
commits on `main`:

| Author address | Commits |
| --- | --- |
| `agent@instinct.com` | 178 |
| `354584476+nawar012822@users.noreply.github.com` | 168 |
| `ahmadnawar012822@gmail.com` | 72 |
| `build@naqla.local` | 11 |
| `bot@naqla.local` | 8 |
| `agent@local` | 6 |
| `agent@naqla.local` | 3 |

28 commits carry a `naqla.local` address and 184 carry an agent address; an auditor opening the
history sees commits by a machine, not by him. It was deliberately not rewritten on handover day:
a force-push of `main` breaks every clone and open pull request and needs every track to stop
pushing at once.

The plan for after the handover:

1. Announce a freeze: no track pushes to `main` for the window.
2. `git filter-repo --mailmap mailmap.txt` where `mailmap.txt` maps `build@naqla.local`,
   `bot@naqla.local`, `agent@naqla.local`, `agent@local` and `agent@instinct.com` to
   `nawar012822 <ahmadnawar012822@gmail.com>`, leaving the noreply address alone.
3. `git push --force-with-lease origin main`.
4. Every track re-clones instead of pulling, and any open pull request is reopened from a fresh
   branch.
5. From then on every clone sets the author once: `git config user.name nawar012822` and
   `git config user.email ahmadnawar012822@gmail.com`.

### Post-handover options, deliberately not done today

- **Arabic display face.** Headings and the hero use Cairo at weight 800. At that weight Cairo draws the lam-ain connector as a long, flat bar, which at 25-31px reads as a small gap inside a word such as العب. Measured on 2026-12-06: the effect survives `font-feature-settings` off, `font-kerning: none`, `text-rendering: auto`, and weights 400/600/700/800, and Noto Sans Arabic renders the same join tight. Not changed, because swapping the face changes every heading on the site and that is not a change to make hours before an audit. If it is ever worth doing, it is one `font-family` line on `h1`-`h4` in the design block of `src/styles.css`.
  The separate defect that was fixed the same day: the hero carried `letter-spacing: -0.9px` (section `h2` -0.4px, brand -0.5px), and negative tracking really does pull Arabic joins apart. All Arabic-bearing tracking is now 0; only Latin strings keep it.
- **Desktop content width.** The shared page container keeps a 24px side margin at any width, so at 1440 the content runs almost full-bleed and cards read as edge-hugging even though they sit inside the box. Measured 2026-12-06: nothing overflows - `scrollWidth` equals `clientWidth` on `/academy` and `/play` at 390, 768, 1280 and 1440 - so this is a taste question, not a bug. The suggested fix is a `max-width` of 1100-1200px, centred, on the shared content container: a few lines in the design block of `src/styles.css`, but it moves every page at once, which is why it was not done on handover day.
- **The design pass itself** is one override layer at the end of `src/styles.css` (from the comment "Design pass, 2026-12-06" to the end of the file) plus `public/hero-board.png`. Revert both with `git revert 339c130 87cf403`, or delete the block.
