# Notifications and comfort settings (5.12, section 10)

## What exists
- In-app only. No push service, nothing paid. Live updates use Supabase Realtime plus a 60 second refresh and a refresh when the tab becomes visible, so a missed realtime message never leaves the list stale.
- Bell in the header (signed in only), a banner when something new arrives, `/notifications` page with category filter, mark read, delete and preferences.
- Preferences (`notification_prefs`): mute all, per-category switches (social, tournament, learning, system), a daily study reminder hour. Moderation notices are always delivered because they concern the account.
- Comfort settings (device only, `naqla-experience` in local storage): text size, high contrast, reduced motion (also follows `prefers-reduced-motion`). Text size does not scale the board pages (`/play`, `/academy`), which have fixed-size layouts.

## Who creates notifications
| Event | Source |
| --- | --- |
| friend request, accepted, game challenge | database triggers in `docs/social-schema.sql` call `emit_notification` |
| tournament started, finished, canceled | trigger `notify_tournament_status` on `tournaments.status` |
| tournament starts within an hour | the app, once, when opened (`treminder-<id>` dedupe key) |
| account suspended or restored | trigger `notify_status_change` on `profiles.status` |
| achievement earned | trigger `notify_achievement` on `user_achievements` |
| welcome | trigger `notify_welcome` on `profiles` insert |
| daily study reminder | the app, once a day after the chosen hour (`learning-<date>`) |

## Adding a notification from another feature
Frontend: `emitNotification(targetUserId, kind, params, link, dedupeKey)` from `src/features/notifications/api.ts`. It never throws; it returns `false` when refused.
Database: `select public.notify_internal(target, kind, params, link, dedupe_key, sender)` from a trigger or security-definer function. It is not callable from the browser.

`params` carries data only (`name`, `tournament`, `lesson`, `reason`, `status`, `code`). Wording lives in the i18n catalog under `notif.<variant>.title/body`, so it follows each reader's language. A new kind needs: the check constraint and `notification_category` in the SQL, `categoryOf` in `types.ts`, the variant list in `format.ts`, and both catalogs (a test fails otherwise).

## Rules the server enforces (not the UI)
- The browser role can read and delete its own rows and set `read_at`; it cannot insert or rewrite content.
- To another person only the social kinds are allowed (rate limited: 5 per minute per recipient, 60 per hour). Moderation and announcement kinds need a staff role; tournament kinds need a moderator or organizer.
- An identical unread notification within 10 minutes is dropped. A `dedupe_key` makes a repeat harmless.
- Muted or switched-off categories create no row. Links must be same-site paths. Rows older than 90 days are removed when a new one is created for that person.
- `params` is limited to 2 KB.

## Known limits
- No push (browser or phone) notifications. Reminders appear when the app is opened. Real push needs a service worker push channel and a provider; the free Web Push standard works without a paid service and is a possible later step.
- No block list check in `emit_notification` itself; the friends layer applies blocks before it calls it.

## Web Push (free)

Reminders reach a phone with the app closed through the browser's own push service (FCM, Mozilla, Apple, Windows). No paid provider.

Flow: a row lands in `notifications` -> trigger `notifications_push` (pg_net) POSTs `{user_id, category}` with header `x-push-secret` to `/api/push` -> the handler (`functions/api/push.ts` on Cloudflare Pages, shared logic in `src/features/push/server.ts`) calls RPC `push_targets` and sends an encrypted push (RFC 8291, VAPID, WebCrypto only) -> `public/sw.js` shows it; tap opens `/notifications`.

- The push text is a generic line per category and language. It never carries message content.
- Only subscriptions on known push hosts are contacted. 404/410 subscriptions are removed with `push_forget`.
- Database setup: `docs/migration-push.sql` (additive, re-runnable). Row `push_config(id=1)` holds the shared secret and the endpoint URL; it has no grants. To move the site to Cloudflare, update `endpoint_url`.
- Server env (set on Cloudflare Pages project naqla-chess-test, the only host): `PUSH_SECRET`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`. Supabase URL and anon key are read from `SUPABASE_*` or `VITE_SUPABASE_*`.
- The public key is also in `src/features/push/config.ts`. Changing the VAPID pair invalidates existing subscriptions.
- The per-device switch is in notification settings. iPhone needs the site added to the Home Screen first.
- Failure never loses a notification: the trigger swallows errors and the in-app center always has the row.

## Files touched outside the notifications area (2026-12-06)

Two files were changed by the notifications track, so whoever owns messages reviews them instead of editing blind:

- `src/pages/MessagesPage.tsx` and `src/features/social/messages.ts`: the open thread and the thread list now keep a realtime subscription (`subscribeToThread`, `subscribeToThreads`), so an incoming message appears without a reload. Each subscription uses its own channel topic, because supabase-js caches channels by topic and refuses handlers on one that is already subscribed. The publication change is `docs/migration-dm-realtime.sql`.
- `docs/migration-dm-notification-prefs.sql` redefines `dm_send` so a direct message follows the recipient's notification settings. `docs/social-dm-schema.sql` still carries the older body; if that file is re-applied, the fix is reverted. Adopt the newer body there.

## Known gap: no editing of posts or comments

A person can write, comment, react, report and delete, but cannot edit their own post or comment; there is no editor in the UI and no update path in the database. The spec only forbids editing someone else's post, so this is a missing feature rather than a bug. It was deliberately left out on 2026-12-06 rather than half-built.

## The bell clears when you open the page

Opening `/notifications` marks everything read once, on mount, so the bell and its number disappear immediately without a reload and without tapping each row. A notification that arrives while the page is open badges the bell again (the store's realtime subscription picks it up); going back to the page clears it again. Reading a direct-message thread also clears the bell for that conversation, because `dm_mark_read` now marks the other person's `message` notifications read too (`docs/migration-dm-bell.sql`).
