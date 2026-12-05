# NAQLA roadmap, driven by the commissioning document

Source: the owner's document "وثيقة التكليف والتنفيذ الشاملة لمشروع نَقْلة" (1,547 lines) plus
section 20 (operations, sustainability, professional launch). Every status below is what was
verified on the live site, not what was intended. Anything not proven end to end is partial.

## Document sections

| Section | Status | Evidence / gap |
| --- | --- | --- |
| 1. Rules before starting (1-15) | followed | no destructive prod changes, no paid services, no secrets in repo or bundle (checked), licences kept |
| 2. What NAQLA is | reference | - |
| 3. What exists today (3.1-3.5) | reference | audit of the starting code done before any work |
| 4. Final vision and shape (4.1-4.5) | done | identity, fonts, responsive rules, home layout, navigation |
| 5.1 Home page | partial | hero, features, coach explainer, real stats, footer done; tournaments strip and upcoming games not built |
| 5.2 Accounts and sign-in | partial | sign up, sign in, sign out, sync done and verified; email confirmation still off, so no SMTP flow |
| 5.3 Player dashboard | partial | account and profile pages exist with real data; rating and result history not built (needs 5.6/5.7) |
| 5.4 Local play | done | verified live, including promotion, check/mate/draw |
| 5.5 Play vs computer | done | engine levels verified live |
| 5.6 Online play vs real people | missing | honest "in development" page only |
| 5.7 Rating and ranking | missing | depends on 5.6 |
| 5.8 Coach and advanced analysis | partial | eval, best moves, labels, graph, replay done; phase summary, critical positions and report export missing |
| 5.9 NAQLA Academy | partial | 11 lessons, 3 levels, per-level placement quiz done and verified; hard gate not in production |
| 5.10 Puzzles and challenges | missing | not built |
| 5.11 Community | missing | honest "in development" page only |
| 5.12 Messages and notifications | missing | not built |
| 5.13 Tournaments and competitions | missing | honest "in development" page only |
| 5.14 Profile and achievements | partial | profile page with real account data; achievements not built |
| 5.15 Achievements and motivation | missing | depends on 5.6/5.10 |
| 5.16 Admin panel | partial | roles, permissions, audit log, moderation, real counts done and verified; Academy content management not built |
| 6. Language and translation | done | ar-EG and en, RTL/LTR verified live |
| 7.1 Frontend | done | React + Vite, deployed on Vercel |
| 7.2 Server and database | partial | Supabase with profiles, games, reviews, roles, audit; online-play tables not created |
| 7.3 Online match control | missing | depends on 5.6 |
| 7.4 Proposed schema | partial | users, profiles, games, reviews, roles, audit exist; friends, puzzles, tournaments, community tables not created |
| 8. Security | partial | RLS on every table, security-definer functions, no secrets in the bundle; CSP and abuse protection not done |
| 9. Performance and stability | partial | board and engine run in the browser without freezing; no monitoring |
| 10. Usability and accessibility | partial | mobile widths, both themes, keyboard focus on new controls; full audit not done |
| 11. Required tests (11.1-11.7) | partial | chess, lessons, i18n, legal, routes, unlock tests exist; account/online/coach/tournament test suites not written |
| 12. Development and GitHub | done | work lands as small PRs on main with real commit history |
| 13. Implementation phases | in progress | phase work continues against this file |
| 14-17. Reports and acceptance | in progress | milestones reported with evidence as they are verified |
| 18. What is required now | in progress | continuous building; no stopping at a plan |
| 20. Operations, sustainability, launch | missing | backups, restore drill, monitoring and launch checklist not done; no paid services, no destructive prod changes without backup and approval |

## Order of work

1. Academy hard gate (5.9) - the one place production contradicts the document.
2. Coach report gaps (5.8): phase summary, critical positions, report export.
3. Tournaments (5.13) and the home strip that points to them (5.1).
4. Community (5.11).
5. Section 20 launch readiness.
Side PRs between these: phone hamburger header, copy reduction, profile polish.
