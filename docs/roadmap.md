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
| 5.1 Home page | partial | hero, features, coach explainer, real numbers, footer done; tournaments strip and upcoming games missing |
| 5.2 Accounts and sign-in | partial | sign up/in/out and sync verified; email confirmation still off, so no verify-email or password-reset flow |
| 5.3 Player dashboard | partial | account and profile pages with real data; rating and result history need 5.6/5.7 |
| 5.4 Local play | done | verified live with promotion, castling, en passant, check/mate/draw |
| 5.5 Play vs computer | done | engine with difficulty levels verified live |
| 5.6 Online play vs real people | missing | honest in-development page only |
| 5.7 Rating and ranking | missing | depends on 5.6 |
| 5.8 Coach and advanced analysis | partial | eval, best moves, labels, graph, replay, jump to mistake done; phase summary, critical positions and report export missing |
| 5.9 Academy | partial | 11 lessons, 3 levels, placement quizzes and the hard gate done and verified; daily challenges not built |
| 5.10 Puzzles and challenges | missing | not built |
| 5.11 Community | missing | in-development page only |
| 5.12 Messages and notifications | missing | not built |
| 5.13 Tournaments | missing | in-development page only |
| 5.14 Profile and achievements | partial | profile with real account data; achievements not built |
| 5.15 Achievements and motivation | missing | depends on 5.6/5.10 |
| 5.16 Admin panel | partial | roles (owner/admin/moderator/coach), audit log, moderation, real counts done and verified; Academy/puzzle/tournament content management and service monitoring missing |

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
moderation columns. Missing: user_settings, friendships, friend_requests, user_blocks,
game_moves, game_players, game_results, rating_history, matchmaking_queue, game_invites,
active_game_state, game_events, courses, lessons, lesson_progress, lesson_questions,
learning_paths, puzzles, puzzle_attempts, daily_challenges, puzzle_progress, tournaments tables,
posts, comments, reactions, reports, notifications, messages.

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
11.5 academy and puzzles: done for lessons and quizzes (every position and answer proven).
11.6 tournaments and community: missing.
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

## 20. Operations, sustainability and launch - missing
Backups and a tested restore, monitoring, launch checklist, email confirmation with a free SMTP
provider. No paid services and no destructive production changes without a backup and the
owner's explicit approval.

## Order of work
1. Coach report gaps (5.8): phase summary, critical positions, export.
2. Tournaments (5.13) and the home strip that points to them (5.1).
3. Community (5.11), then puzzles (5.10).
4. Online play and rating (5.6, 5.7) with server authority (7.3).
5. Section 20 launch readiness.
Side PRs between these: phone hamburger header, copy reduction, profile polish.
