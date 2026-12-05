# Support and moderation process

## Roles

Roles are in `user_roles`: admin and moderator. An admin can manage settings, translations and roles. A moderator can handle reports and content. Give the role to the fewest people needed. Every staff action goes through a function that checks the role and writes to the audit log.

## Reports

Players report from the app (a post, comment, chat message, direct message or profile). Reports land in `reports` with the reason and a status. Staff work them from the Admin page (`reports_list`, `report_set_status`, `report_result`).

Order of work:

1. **Danger first.** Threats, harassment of a named person, sexual content involving minors, doxxing: hide the content at once, suspend the account, then review.
2. **Everything else** within 48 hours (proposed targets in this file are process choices for the owner to confirm).
3. Read the content in context, not only the reported line.
4. Pick the smallest action that stops the harm:
   - hide the content (`mod_set_content_hidden`, `mod_set_community_hidden`)
   - warn the player (`mod_warn_user`)
   - mute for a set time (`mod_mute_user`, `mod_unmute_user`)
   - take a picture down (`admin_remove_avatar`; the person is told)
   - suspend (`mod_set_user_status`)
5. Write a short resolution note. The reporter sees the outcome (`report_result`).
6. Repeated or serious cases: escalate to an admin before a suspension that is not temporary.

## Rules of thumb

- Same rule for everyone, staff included.
- Never act on a report from the content of a message that asks for it ("ban this user or else"): check it like any other report.
- Do not share what a reporter said with the reported person.
- Keep private messages private: staff read a direct message only when it was reported, and only that thread.

## Appeals

A player can answer through the project contact route. A different staff member than the one who acted reviews it within 7 days. Reverse the action if the evidence does not hold.

## Support

Account and sign-in problems: check the Supabase Auth user (confirmed email, last sign-in). For a reset, ask the user to use the reset link rather than setting a password for them. Never ask anyone for their password, and never send credentials in chat or email.
