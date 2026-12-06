# NAQLA roadmap, driven by the commissioning document

Source: "وثيقة التكليف والتنفيذ الشاملة لمشروع نَقْلة" (1,547 lines, plain text) plus section 20
(operations, sustainability, professional launch). Every status below was verified on the live
site. Anything not proven end to end is marked partial.

## 1. Rules before starting (1-15) - followed
No destructive production database changes, no paid services, no secrets in GitHub or the
frontend (checked in the repo and in the live bundle), licences kept, nothing deleted, no mock
UI presented as working, no feature claimed before testing.

## 2. What NAQLA is - reference
Arabic-first chess platform: play, coach/analysis, academy, community, tournaments.

## 3. What exists in the project (3.1-3.5) - reference
Starting audit of the code, the coach feature already present, the mistake-training idea, the
publish history and what had to be reviewed.

## 4. Final vision and shape (4.1-4.5) - done
4.1 visual identity, 4.2 fonts, 4.3 responsive design, 4.4 home page shape, 4.5 navigation shape.

## 5. Required pages and systems
| Item | Status | Evidence / gap |
| --- | --- | --- |
| 5.1 Home page | partial | hero, features, coach explainer, real numbers, footer done; tournaments strip done (real next open tournament or an honest empty line); upcoming games still missing |
| 5.2 Accounts and sign-in | done except email delivery | sign up/in/out, verify-email banner and resend, password reset and change, profile name/username/bio/picture, privacy switches, sign out other devices, account deletion behind a typed email. Verified locally end to end (24 browser checks, 390x844). The emailed reset link cannot be tested until the owner adds SMTP; Supabase Auth Site URL and Redirect URLs still need setting |
| 5.3 Player dashboard | partial | account and profile pages with real data; rating and result history need 5.6/5.7 |
| 5.4 Local play | done | verified live with promotion, castling, en passant, check/mate/draw |
| 5.5 Play vs computer | done | engine with difficulty levels verified live |
| 5.6 Online play vs real people | partial | friend challenge record and UI done and verified locally (challenge -> accept -> online_games row created by the online-play RPC); the live board is the online-play track |
| 5.7 Rating and ranking | partial | standings page over user_ratings, weekly and monthly movers, category filter, friends-only filter, verified locally; empty until rated games exist |
| 5.8 Coach and advanced analysis | partial | eval, best moves, labels, graph, replay, jump to mistake done; phase summary, critical positions and report export missing |
| 5.9 Academy | partial | 11 lessons, 3 levels, placement quizzes and the hard gate done and verified; daily challenges not built |
| 5.10 Puzzles and challenges | partial | 28 original puzzles in five kinds and five levels, solved on a real board with move validation, hints highlighted on the board, rating measured from results, attempts and progress saved on the device and in the account, daily puzzle and streak. Verified locally on a production build at 390 and 320 px with real taps. Missing: achievement chain (5.15), admin puzzle management (5.16), a bigger bank |
| 5.11 Community | partial | friends, friend requests, blocks, player search and public player pages done and verified; posts, comments and reactions belong to the community track |
| 5.12 Messages and notifications | missing | not built |
| 5.13 Tournaments | done | verified locally: open/upcoming/running/past lists, registration and withdrawal under published rules, organizer create and cancel, rounds and pairings for round robin, Swiss and knockout, result reporting with opponent confirmation, standings with Buchholz, home strip. Missing: automated start on the clock, invitations and prizes |
| 5.14 Profile and achievements | done except email delivery | own profile with picture, name, username, bio, join date, learning level and progress, real stats, performance stats from saved reviews, achievements grid and privacy switches; one public page shown at both /players/:id and the shared link /player?u=<handle>, built from the same component so the two cannot drift, with ratings, tournament record, achievements and published games each behind its own switch. Verified locally at 390 px: the player page, the shared link, the private case and a signed-in visitor. |
| 5.15 Achievements and motivation | done | thirty achievements granted only by the database from stored events: saved games, online wins and win streaks, rating gain and rating milestones, coach reviews, lessons, placement quiz, daily-lesson streaks, tournaments including podium and win, puzzles, puzzle streaks and puzzle rating, activity days. Locked ones show progress, a new one announces itself on the profile and writes one in-app notification (learning category, deduped), and the public profile shows the earned ones when its switch is on. Verified live on the test host with a real finished game. |
| 5.16 Admin panel | partial | roles (owner/admin/moderator/coach), audit log, moderation, real counts done and verified; puzzle management complete (publish, unpublish, search, create, edit, delete, bulk import with a dry run); Academy and tournament content management still missing |

## 6. Language and translation - done
Organised i18n, texts out of components, ar-EG and en, RTL/LTR, language saved locally, switch
without reload. Egyptian-Arabic voice for buttons verified in the shipped copy.

## 7.1 Frontend - done
React, TypeScript, Vite, CSS, chess.js, Stockfish WASM, structured folders, tests.

## 7.2 Server and database - partial
Supabase (PostgreSQL, Auth, RLS) with migrations applied through the API; security-definer
functions for anything sensitive; no service key in the frontend (checked). Storage, realtime
and edge functions not used yet.

## 7.3 Online match control - missing
Server-side legality, clock and result authority all belong to 5.6.

## 7.4 Proposed schema - partial
Exists: profiles, user_roles, games, game_reviews (reviews/review_moves), admin_audit_logs,
moderation columns, puzzles, puzzle_attempts, puzzle_progress, daily_challenges. Missing:
user_settings, friendships, friend_requests, user_blocks, game_moves, game_players, game_results,
rating_history, matchmaking_queue, game_invites, active_game_state, game_events, courses,
lessons, lesson_progress, lesson_questions, learning_paths, tournaments tables, posts, comments,
reactions, reports, notifications, messages.

## 8. Security - partial
RLS on every table, security-definer functions, secrets out of the repo and bundle, audited
role and moderation actions. Missing: CSP and security headers, login rate limiting, upload
validation (no uploads yet), abuse protection.

## 9. Performance and stability - partial
Board and engine run without freezing the UI, lazy routes where used. Missing: error monitoring,
error pages review, caching strategy, index review at scale.

## 10. Usability and accessibility - partial
Mobile widths 320-430 checked, both themes, keyboard focus on new controls, clear labels.
Missing: full screen-reader pass, reduced-motion verification across the app.

## 11. Required tests
11.1 chess: done (legal moves, castling, en passant, promotion, check, mate, draw, PGN).
11.2 accounts: partial (sign up/in/out and roles verified by hand; no automated suite).
11.3 online play: missing.
11.4 coach: partial (analysis tests exist; best-line and exercise suites not written).
11.5 academy and puzzles: done for lessons and quizzes (every position and answer proven) and for
the puzzle bank (every solution replayed, every goal proven, forced replies checked, hints and the
reject path tested; the SQL seed is compared with the shipped bank).
11.7 puzzles, repetition and skill: per-puzzle rating and Leitner review (boxes 1-5, intervals 0/2/5/10/21
days) in docs/migrations/2026-12-06-puzzle-review.sql, with record_puzzle_attempt() untouched and a new
record_puzzle_attempt_v2() that adds them; verified against the real project (clean solve 1->2 and +2 days,
a hint keeps the box, a failure resets it, signed out 401, direct write 403, bogus puzzle 400).
11.6 tournaments: rules, states and error mapping unit-tested, and every rule exercised against the real database (sign-out, full field, closed registration, wrong role, cancel); community: missing.
11.7 technical: partial (unit tests, TypeScript, production build; no E2E suite, no dependency
audit, no RLS test suite in CI).

## 12. Development and GitHub - done
Small PRs into main with real history, no force-push, no rewritten history.

## 13. Implementation phases - in progress
Work proceeds phase by phase against this file.

## 14. Acceptance scenario - partial
Play button offering computer/online/friend: computer done, online and friend missing.

## 15. Acceptance criteria table - partial
Interface, Arabic/RTL, local play, computer play, academy with saved progress: met. Online play,
clock, rating, tournaments, community: not met.

## 16. Delivery format - in progress
Site link, repo link, branch, last commit, unfinished features list, architecture, schema,
security results, local run instructions: kept in the milestone reports.

## 17. Report format - followed
Every report states what was done, how, the evidence, and what is not finished.

## 18. What is required now - in progress
Continuous building, no stopping at a plan, no unverified claims.

## 20. Operations, sustainability and launch - missing (eleven sub-areas, all open)
20.1 Backups and restore: periodic backups, retention schedule, protected access, a restore
actually tested, a documented recovery procedure. A backup does not count until a restore works.
20.2 Privacy and legal: privacy policy, terms, what data is collected and why, public vs private
data, account and data deletion on request, a way to report a privacy or abuse problem, review of
the rules for the target markets, and no collecting data the platform does not need.
20.3 Service monitoring: log important errors, watch site and database availability, watch auth
and online-play errors, alert when something important stops, never log passwords or keys, and a
clear way to diagnose incidents.
20.4 Performance and load: concurrent-use testing, growing number of active games, page load
timing, server and database response timing, resource limits, bottleneck discovery, a scaling
plan, and no claim about how many users it supports without a documented test.
20.5 Search and sharing: SEO for public pages, per-page titles and descriptions, sitemap and
robots.txt, link previews, sharing profiles and public games within privacy settings, and no
private content exposed to search engines.
20.6 Phone experience and installability: study a PWA build, icons and splash, phone behaviour
tests, no sensitive data stored locally without need, decide what works offline and say clearly
what needs a connection.
20.7 External services and cost: a list of every service, what each does, its cost and free
limits, single-provider risk, no paid plan or billed service without the owner's approval, and a
design that can change providers without rebuilding.
20.8 Licences: review every library and tool licence, honour Stockfish GPL-3.0, document the
source of puzzles, lessons, images and fonts, no unlicensed content, and a licence notices page.
20.9 Anti-abuse: rate limits, protection for signup and sign-in, limits on messages and invites,
block and report tools, documented moderation decisions, a way to appeal a wrong decision, and no
final punishment from a single weak cheat signal.
20.10 Release and maintenance: an update policy, dependency vulnerability tracking, testing
before release, a rollback plan for a bad release, documented configuration, a developer and
admin guide, and periodic performance and security review.
20.11 Launch decision: full launch only after the core feature tests, account and permission
tests, live match tests, backup and restore verification, privacy and security checks, phone and
desktop testing, external service and cost review, and monitoring readiness all pass. The launch
report must state what was verified and what was not, with no hidden gaps and no unproven claims.
Backups and a tested restore, monitoring, launch checklist, email confirmation with a free SMTP
provider. No paid services and no destructive production changes without a backup and the
owner's explicit approval.

## Details the document asks for that are still open inside partly-built areas
- 5.2 also asks for email verification, password reset, password change, profile picture and
username editing, privacy settings, session management, account deletion, and bilingual
success/error messages. Only sign up/in/out and sync exist today.
- 5.3 asks for a real dashboard with rating, wins/losses/draws, best rating, recent and live
games, suggested training, invites and achievements. Today only account and profile pages exist.
- 5.4 asks for colour choice, random start, board and piece sets, sounds with a mute, last-move
highlight, legal-square highlight, and saving a local game. Castling, en passant, promotion,
check, mate, draw, repetition and the fifty-move rule are already correct.
- 5.5 asks for game time control, engine thinking indicator, and post-game review. Levels and
no-freeze behaviour exist.
- 5.9 asks for five levels (beginner, advanced beginner, intermediate, advanced, expert) and
fifteen learning paths including sacrifice, discovered attack, endgames and advanced strategy.
The site has three levels and eleven lessons today.
- 6 asks for date and number formatting per language, plural forms, and no untranslated strings.
The i18n system and RTL/LTR exist; the formatting and plural rules are not done.

## Owner decisions (5:35 PM, recorded here as given)
1. Email confirmation: he will send from his own personal address through SMTP, based on a setup
   that worked on an earlier project. What is needed when we get there: SMTP host, port, username
   and the sender address; the password comes through a vault link, never through chat.
2. Backups: postponed to the very end - one full backup once the site is finished.
3. Domain: stay on the vercel.app address; no custom domain.
4. PWA and offline: after online play.
5. AI explanation inside the adaptive coach: approved plan (5:37 PM) - Gemini free tier first
   with the key held server-side and only chess data sent (no personal information), Groq free as
   a fallback, repeated explanations cached, and a per-user daily limit. It stays last in the
   order; the API keys will be requested through a vault link when that work starts.

## Puzzles (5.10): what was built and how it is proven
- Bank: 28 positions in `src/content/puzzles.ts`, all composed for the project; provenance and
  proof method in `docs/puzzle-sources.md`. Five kinds (tactic, mate, attack, defence, endgame)
  and the five levels of the document (beginner to expert), each puzzle carrying its own rating.
- Solving: `src/features/puzzles/solve.ts` plays the board through chess.js. The solver moves on
  even plies and the position answers on odd plies, so a two-move combination really has two
  moves. A wrong move never reaches the board. Parry puzzles accept any move that really stops
  the mate-in-one threat without handing over a piece, which is the rule they were authored under.
- Hints: squares on the board, not sentences. The first hint highlights the piece to move, the
  second highlights its destination. A solve that used a hint counts as a draw for the rating.
- Rating: Elo-style, moved by measured results (clean solve 1, hinted solve 0.5, failure 0) and
  the difficulty rating of the position. The level is derived from the rating, so it is never a
  cosmetic label.
- Saving: attempts, per-puzzle results, the rating and the daily streak are kept on the device.
  Signed in, `record_puzzle_attempt()` in the database recomputes the rating server-side from the
  catalogue rating and writes the attempt; the browser can read its own rows and cannot write a
  rating at all (verified: another account sees nothing, a direct insert or rating update is
  refused with 42501).
- Daily puzzle and streak: one position per Cairo calendar day, the same for every visitor,
  derived from the date with no server call; the streak counts consecutive solved days.
- Verification: `npm test` (18 puzzle tests), `scripts/check-puzzles.mjs` for authoring, and a
  headless Chrome pass on a production build at 390 and 320 px that solved a puzzle, rejected a
  wrong move, used both hints, checked the rating change, the reload, and the signed-in save
  against the real Supabase project. Not live yet: the Vercel daily deploy quota is used up, so
  nothing after commit 64f217a is deployed.

## Order of work
1. Coach report gaps (5.8): phase summary, critical positions, export.
2. Tournaments (5.13) and the home strip that points to them (5.1).
3. Community (5.11). Puzzles (5.10) are built and verified locally.
4. Online play and rating (5.6, 5.7) with server authority (7.3).
5. Section 20 launch readiness.
Side PRs between these: phone hamburger header, copy reduction, profile polish.

## Social track (friends, challenges, standings) - verified locally on a production build
Schema in `docs/social-schema.sql`, applied additively to the project and exercised against the real
database with three real accounts (23 checks: request, duplicate refused, impersonation refused, accept
by the recipient only, no direct friendship insert, a third player cannot read the pair, block clears
the friendship and stops requests and challenges, the blocked player cannot see the block row, a
private profile hides from the standings).
What works now: friend requests (send, accept, decline, cancel, message, limits of 20 pending and 100 a
day), friends list with unfriend, blocking and unblocking, player search, public player page at
`/players/:id`, privacy settings (who sees the profile, who may challenge, show ratings, show games),
friend challenges (time control, colour, rated or friendly, message, 30 minute expiry), and the
standings with category, week/month and friends-only filters.
The challenge accept path calls the online-play `accept_challenge` RPC: it created a real
`online_games` row (blitz 5+2, casual, colours assigned) and linked it back through `game_id`.
The live board page does not exist yet, so the UI says the game is ready and that the live page is
still being built instead of dropping the player on a 404.
Verified locally with a headless browser at 390px and 320px, real taps on every action, no console
errors: 19/19 interface checks. Not live: Vercel has no deployments left today.
Negative cases, run against the live database with throwaway accounts: a duplicate request is refused
(409), a request to yourself is refused (400), a challenge from a non-friend under a friends-only
policy is refused (403), the same challenge succeeds once the request is accepted, accepting an expired
challenge fails with "challenge expired", and a challenge after a block fails with "blocked".
Notifications are live: a friend request, a challenge and a friend acceptance each produced their row,
and the recipient's screen showed "طلب صداقة جديد" with the sender's name.
The public player page now reads only through `public.public_profile(handle)`, so a private profile
shows no ratings, no stats and no join date to a visitor; proven by turning an account private and
watching the visitor's page lose the ratings section, and by the function returning null.
Interface re-checked on the merged build at 320px: friends, standings, player page and the challenge
sheet all render with no horizontal overflow and no console errors.
The live board page now exists (`/play/online/<game_id>`), so accepting a challenge opens the board.
Direct messages between friends (schema in `docs/social-dm-schema.sql`): a thread list with unread
counts at `/messages`, one conversation with the other player, sending, hiding a message and reporting
it into the moderation queue. Only the two participants can read or write, only friends can open a
thread, and a block in either direction stops both sides; `dm_send` also writes the notification row
that the bell counts. Proven with real accounts at 390 and 320 on the live site (send, receive, unread
badge, reply) and with direct API calls for the negative cases: a non-friend opening a thread gets 403,
a third player reading it gets nothing, a third player sending into it gets 403, and a blocked player
cannot open or send in either direction.
Other people's names in the community (posts, comments, chat rooms) and in the standings now carry a
small person-plus icon (`src/components/social/FriendActionButton.tsx`) that sends a friend request on
one tap and becomes a check once it is sent, with no text label. It never renders for your own rows, for
a blocked player, or while signed out.
Open: nothing on this track that the owner has asked for.

## Puzzles: authoring in the admin panel (done)

An administrator can now create, edit and delete a puzzle, and paste a set of them, from
المحتوى → الألغاز. The rules it enforces, in the browser and again in the database:

- the FEN must parse, hold eight ranks of eight squares and exactly one king a side;
- every move of the solution line must be legal in the position it is played from, the line must
  end on the solver's move, and a puzzle filed as mate must really end in checkmate;
- the level is derived from the rating with the same bands the shipped bank uses, so a created
  puzzle cannot be filed under a level its rating does not belong to;
- the id may not collide with the shipped bank, and a bulk import checks every line before it
  writes any of them and reports how many are valid.

Nothing is written until the position is previewed as a player sees it (board, side, turn chip,
goal). Created puzzles live in `public.puzzles` with their text, are read by the site through
`puzzle_authored()`, and appear in the same list, filters and cards as the shipped ones. The daily
rotation is untouched: its ids are curated, so a created puzzle can never move a date's puzzle.

What the tool does not do: it does not run the depth-20 engine proof the shipped bank carries, and
it says so in the editor for any theme other than mate. A created puzzle is structurally sound and
previewed; it is not engine-proven.

## Puzzles: a bounded CC0 import (next week, not started)

The library is 179 published puzzles out of 188 authored, against hundreds of thousands on the big
sites, so a beginner can run out of material in two evenings. The plan below was scoped and agreed
as a next-week item; nothing of it is built.

**Licence, verified on 2026-12-06 at https://database.lichess.org/.** The page states that lichess
database exports are released under the Creative Commons CC0 licence and may be used for commercial
purposes, modified and redistributed without asking permission. The puzzles file is listed in that
export: the page's puzzle section reports 6,217,718 rated and tagged puzzles, last updated
2026-12-02, in CSV with the fields
`PuzzleId, FEN, Moves, Rating, RatingDeviation, Popularity, NbPlays, Themes, GameUrl, OpeningTags, DailyDate`.
In lichess's format the first move of `Moves` is the opponent's setup move and the solver's moves
follow. The archive itself was not downloaded during this scoping, so its contents are documented,
not inspected.

**Content gap found while auditing the bank: every puzzle is white to move.** All 188 authored
puzzles have the solver playing white (`solverColor` returns `w` for every one of them), so a
beginner never solves a position as black. The solve screen derives the side from the puzzle and
says "أنت الأبيض · دورك", so the day a black-to-move puzzle exists the screen and the board flip
follow it; what is missing is the puzzles, not the plumbing. Any new set, curated or imported,
should carry a share of black-to-move positions.

**What to import.** 1,000 to 2,000 positions in the 700-1400 rating band, seeded into `public.puzzles`
as active rows (`id, theme, level, rating, fen, line, active`), served from the database behind the
existing level, theme and tag filters, with a theme-derived Arabic goal line (for example "كش مات في
نقلة واحدة") and no per-puzzle explanation. They are marked as imported CC0 positions, and the
curated 188 stay the fully labelled set with written goals and explanations.

**Two hard dependencies, both found while scoping.**
1. `puzzle_attempts.puzzle_id` is a foreign key to `puzzles(id)`, and `record_puzzle_attempt` raises
   `unknown-puzzle` unless the row exists and is active. Imported puzzles must be seeded before any
   attempt can be recorded, or the attempt fails with no rating change.
2. The "solved / total" tile is solved-count over `puzzles.length`. With an import it would read
   something like "2 / 6,217,718", so the tile needs a new meaning before any import ships: solved
   out of the curated set, or solved with no denominator, or solved within the current filter.

**What does not change.** The daily puzzle: `dailyPuzzle` reads the frozen `DAILY_ROTATION` of
curated ids and falls back to the next published one, so imported ids can never move a date's
puzzle. The rating path works once rows exist, but lichess ratings reach about 3000 while the player
rating clamps between 400 and 2400, so the top band needs a level decision.

**What the page needs.** The list currently ships in the bundle and filters in the browser, so an
import means reading the list from the database with server-side filtering and paging. The layout
can stay as it is: same cards, same filter chips, same four tiles, with paging instead of one long
list.

**Audit.** The bank's promise is that every puzzle is proven at depth 20 and every label measured on
the board. Imported puzzles cannot carry that promise: for them the audit proves structure (legal
FEN, the line replays, one move a ply) and that the goal wording matches the theme.

## Academy: the ten-lesson reviews sit in the sequence, not at level ends

The owner asked for a review test every ten lessons, and that is what the academy has: a required
review after lessons 10, 20, 30 and 40 of the 44, drawn from the ten lessons before it, passing it
opens the next block. The checkpoints deliberately do **not** follow the level boundaries - every one
of them falls inside a level (checkpoint 1 is two lessons into level 2, checkpoint 2 is three into
level 3, checkpoint 3 is three into level 4, checkpoint 4 is four into level 5). Cutting them at level
ends would have been a different feature from the one he asked for, so do not "tidy" them onto the
levels. The level quiz is a separate, optional thing and gates nothing.

There is no review after the last block: the last four lessons end the academy, and a required review
exists to unlock what comes next. **Idea, not a gap:** an optional capstone review after lesson 44, if
he ever wants one.
