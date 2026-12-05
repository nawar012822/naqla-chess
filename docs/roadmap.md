# NAQLA roadmap, driven by the commissioning document

Source: the owner's document "وثيقة التكليف والتنفيذ الشاملة لمشروع نَقْلة" plus section 20
(operations, sustainability and launch). This file is the running checklist. Every status is
what was verified on the live site, not what was intended.

Sections of the document found so far (the rest are read from the document directly, not from
memory, and added here section by section):
1. تعليمات أساسية قبل البدء (rules 1-15)
2. ما هو مشروع نَقْلة؟
3. ما الموجود حاليًا في المشروع؟
4. الرؤية النهائية وشكل الموقع
5. الصفحات والأنظمة المطلوبة
   5.1 الصفحة الرئيسية
   5.2 الحسابات وتسجيل الدخول
   5.3 لوحة اللاعب
   5.4 نظام اللعب المحلي
   5.5 اللعب ضد الكمبيوتر
   5.6 اللعب أونلاين ضد أشخاص حقيقيين
   5.7 نظام التصنيف والترتيب
   5.8 المدرب الشخصي والتحليل المتقدم
6. ... (to be extracted from the document)
20. متطلبات التشغيل والاستدامة والإطلاق الاحترافي

## Status by area (verified on production unless marked)

| Area | Status | Evidence |
| --- | --- | --- |
| Board, local play, engine levels, move list, undo, rematch, flip, promotion, check/mate/draw | done | clicked through live; promotion fix PR #10 |
| PGN import, export, copy, download; chess.com import | done | verified in an earlier session |
| Analysis: eval, best moves, blunder/mistake labels, graph, replay, jump to mistake | done | verified in an earlier session |
| Analysis: phase summary, critical positions | partial | not proven end to end |
| Analysis: export report | missing | no export action in the UI |
| Academy: 11 lessons, 3 levels, proven positions | done | verified live |
| Academy: placement quiz per level, proven answers | done | verified live |
| Academy: hard gate (locked lessons, URL refusal, quiz unlocks earlier levels) | missing | rules + tests on feat/academy-hard-gate (ce14b5f), not merged |
| Accounts: sign up, sign in, sign out, progress and reviews synced | done | verified live, including a fresh device |
| Owner role, badge, owner-only panel with real numbers | done | verified from the database and a real session |
| Roles owner/admin/moderator/coach with server-side enforcement and audit log | done | verified as four accounts |
| Moderation: hide/restore content, suspend/restore member, audited | done | verified live, PR #18 |
| Email confirmation on with free SMTP | missing | still off in the project |
| Arabic/English, RTL/LTR, light/dark | done | verified live in both themes |
| Home: hero, features, coach explainer, real stats, footer with legal links | done | verified live |
| Home: tournaments section, community section | missing | honest "in development" pages only |
| Tournaments system (5.6/5.7 area) | missing | not built |
| Community | missing | not built |
| Phone header (hamburger) | partial | drafted on feat/mobile-menu (6869a6b), not merged |
| Copy reduction across pages | missing | not started |
| Legal pages, licences, no secrets in repo or bundle | done | verified live and by scanning the bundle |
| Section 20: backups/restore, launch readiness | missing | plan only; no paid services, no destructive DB changes without backup and approval |
