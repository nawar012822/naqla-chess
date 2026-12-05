# Privacy process

What the product stores and how a request is handled. This describes the system as built; if the product changes, change this file in the same commit.

## What is stored

- Account: email, password hash (held by Supabase Auth, never by this app), display name, optional picture and bio, privacy settings.
- Play: saved games and reviews, online games and moves, ratings and rating history, puzzle and academy progress, achievements.
- Social: friend links, friends-only messages, community posts and comments, chat messages, blocks, reports, notifications, push subscriptions.
- Local only, in the browser: language, theme, board style, quick review summaries when signed out.
- Moderation: warnings, mutes, report outcomes and an audit log of staff actions.

Profile pictures show only for public profiles or the owner (`public_avatars`). Private profiles show a letter.
Earned achievements show on a public profile and always to their owner, private profile or not (`user_achievements`). The catalog holds gameplay keys only; an internal or moderation badge must not be added to it without narrowing that policy first.

## Who can see it

Row level security is on for every table; most tables are reachable only through functions that check the caller. Moderators and admins act through named functions that write to the audit log. Staff roles are in `user_roles`.

## Requests

| Request | How |
| --- | --- |
| Delete my account | The user does it in Settings, Security (`delete_own_account`). It requires typing the account email. |
| Remove a picture or post that is not mine to keep | A report, then a moderator action (`admin_remove_avatar`, `mod_set_content_hidden`). |
| Correct my data | The user edits it in Settings and Profile. |
| Get a copy of my data | Not self-service yet. A staff member with database access exports that user's rows and sends them over a private channel. Check the person controls the account email first. |
| Privacy question | Through the project page on GitHub (the contact route in the app's privacy text). |

Proposed target (a process choice for the owner to confirm, not something the app enforces): reply within 7 days. Never send personal data to an address that was not confirmed as the account's email.

## Retention

Deleted accounts lose their profile and personal rows. Backups made before the deletion still contain the data until they are removed; the proposed rule is to delete backups older than 30 days (owner to confirm). Audit log entries about staff actions are kept.

## Not collected

No ads, no trackers, no analytics cookies. The page loads fonts from Google Fonts, so Google sees the visitor's address when the fonts load (self-hosting the fonts would remove that). The coach sends engine facts (no names or emails) to the configured AI providers.
