# Launch checklist

Tick each line only when it was checked on the live site. "Owner" means it needs an account or decision only the project owner can give.

## Must be done before opening to other people

- [ ] **Owner:** turn email confirmation back ON (Supabase, Authentication, Sign In / Providers, Email). It is OFF now (`mailer_autoconfirm`) for testing.
- [ ] **Owner:** set up custom SMTP (free tier of Brevo, or similar) so confirmation and reset emails are not limited to 2 per hour. Send a test reset and confirm it arrives and the link opens on the live site.
- [ ] Supabase Auth Site URL points at the real public address (it is still `https://naqla-chess.vercel.app`) and the redirect allow list holds only addresses that are really used. `naqla-chess-test.pages.dev` was added for testing.
- [x] Security headers and enforced CSP live (verified 2026-12-05, no violations, engine runs).
- [x] API rate limit and body cap live (verified 2026-12-05).
- [x] Password minimum 8.
- [ ] Backup taken and restore check passed on the day of launch (`docs/operations.md`).
- [ ] Remove test accounts (`docs/cleanup-test-accounts.sql`, read the SELECT first).
- [ ] Privacy policy, terms and the contact route read through once (`docs/privacy-process.md`).
- [ ] Moderator account(s) exist and the report flow was tried end to end (`docs/support-moderation.md`).
- [ ] An uptime check is watching the site.
- [ ] Production keys (AI providers, VAPID, push secret) are Pages encrypted variables, none in the repo (`git log -S` search for key prefixes is clean).
- [ ] Supabase and Cloudflare tokens given to the build agents are revoked or rotated (the Supabase token expires about 2026-12-12).

## Optional, later

- [ ] **Owner:** Cloudflare Turnstile (free) on sign-up to stop scripted accounts. Needs a Turnstile widget created in the Cloudflare dashboard; the secret goes into Supabase (Authentication, Attack Protection), the site key into the front end.
- [ ] Custom domain with HTTPS (free on Cloudflare Pages), then update Site URL, the redirect list and the `sitemap.xml` and `robots.txt` hosts.
- [ ] Cloudflare Web Analytics.
- [ ] Supabase leaked-password protection (paid plans only; not available now).
- [ ] Error reporting: built in; apply `docs/migrations/2026-12-05-client-errors.sql` (steps in `docs/operations.md`) and check one test error arrives.

## Quick smoke test after every deploy

1. Home loads in Arabic and English at 320 and 390 px, no horizontal scroll.
2. Play a few moves against the computer (engine runs).
3. Sign in, open the profile, sign out.
4. `curl -I` the site: CSP, `X-Frame-Options`, HSTS present.
5. Browser console: no CSP errors, no uncaught errors.
