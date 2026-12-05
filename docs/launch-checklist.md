# Launch readiness (spec section 20)

Status as of 2026-12-05 late evening, main at abc4efd plus the security fixes below. Strict reading: a line is **done** only when it was checked on the live site or the live database. Locally tested only counts as **partial**. **blocked** names who or what is needed. **open** is work nobody has done yet.

**Verdict: not ready for a full launch.** Section 20, part 11 requires working backups with a tested restore, monitoring with alerts, phone and desktop tests, and a services and cost review. Several of those are open or blocked (see the end).

## 1. Backup and restore

| Criterion | Status | Evidence or blocker |
| --- | --- | --- |
| Periodic backups of the database | partial | `npm run backup` exports 48 tables read-only with a checksum manifest. Run by hand 4 times today against the live project. Nothing runs it on a schedule. Open: schedule it (owner machine or a free CI cron once the token has the workflow scope). |
| Backups of important files | open | Profile pictures and other storage files are not in the export. `auth.users` is not in it either. |
| Schedule and retention defined | partial | Proposed in `docs/operations.md` (before every migration, weekly, keep 4) and `docs/privacy-process.md` (30 days). Owner has not confirmed. |
| Backups protected from unauthorized access | partial | Output goes to a git-ignored folder, never uploaded. No encrypted offsite storage exists. |
| Restore actually tested | partial | `npm run restore-check` restores into a scratch in-memory Postgres and compares row counts and checksums: passed on 3 live backups (46, 47 and 48 tables). It restores data only, not foreign keys, defaults or policies, and not into a real Supabase project. **blocked:** a full `pg_dump` restore rehearsal needs the database connection string from the owner. |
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
| Watch site and database availability | open | No uptime check is set up. Needs a free uptime service account (owner). |
| Watch auth errors and live play errors | open | Only the dashboards' logs. No alerts. |
| Alerts when a key service is down | open | None configured. |
| No passwords, keys or secrets in logs | partial | The reporter sends no secrets. `npm run scan:secrets` (`scripts/secret-scan.mjs --history`) covers 312 commits and the tree: no key patterns, and the pattern set is itself tested against a known-positive fixture. Provider logs were not inspected. |
| Clear way to diagnose and fix outages | done | `docs/operations.md` incident steps. Not exercised in a real incident. |

## 4. Performance and load

| Criterion | Status | Evidence or blocker |
| --- | --- | --- |
| Concurrent use, many active games, page timings, server and DB response times, limits, bottlenecks, scaling plan | open | No load test and no timing measurement has been done. The site must not claim any user capacity. A free option: k6 or a Node script against the test host, plus Supabase reports. The rate limiter is per Cloudflare isolate and not a quota. |

## 5. Search engines and sharing

| Criterion | Status | Evidence or blocker |
| --- | --- | --- |
| Titles and descriptions per page | done | Set per route (`src/lib/seo.ts`); not re-checked live for every route. |
| Sitemap and robots.txt | partial | Now generated at build time from `src/lib/site.ts` (`scripts/site-url.mjs`), and the build fails if any other hostname appears in `dist`. Verified in `dist`: canonical link, `og:url`, `og:image`, `robots.txt` and all 15 sitemap entries name `https://naqla-chess-test.pages.dev`. Locally verified; the live copies update with the next deploy. A custom domain is one line in `src/lib/site.ts` plus DNS. |
| Link previews | partial | Open Graph and Twitter tags exist, the image is the app icon, `og:url` is the vercel host. No real share card. |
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
| Provider can be swapped | partial | Coach providers are pluggable (`docs/coach-providers.md`). Hosting runs on Cloudflare Pages with Vercel config kept as backup. Supabase is not swappable without work. |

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
| Rate limits | done | Verified live: 429 under burst on `/api/*`, 413 oversized body. Per isolate, best effort. Friend requests (20 pending, 100 a day) and challenges (20 an hour) are limited in the database. |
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
| Test updates before release | partial | CI runs tests, typecheck and build on every push. 251 unit tests on main. CI jobs for the RLS probe and e2e are written but **blocked**: the GitHub token lacks the workflow scope. |
| Rollback plan | partial | Cloudflare Pages rollback described in `docs/operations.md`. Never exercised. |
| Setup documented | partial | `README.md`, `docs/operations.md`, `docs/accounts.md`, `docs/architecture.md`. Env variable list for Pages not consolidated. |
| Developer and admin guide | partial | Process docs exist; no admin user guide. |
| Periodic performance and security review | open | Today's security pass is the first. |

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

1. Database connection string for the restore rehearsal.
2. GitHub token with the `workflow` scope (and Actions read) for the CI jobs in `docs/ci/ci.yml.proposed`.
3. Cloudflare Turnstile widget (optional but recommended before opening sign-up).
4. Turn email confirmation back on, with free SMTP (Brevo or similar).
5. Final domain (SEO, redirects, share previews all depend on it).
6. Confirm the proposed retention and response-time targets, and a real contact address.
7. A free uptime service account for availability alerts.
