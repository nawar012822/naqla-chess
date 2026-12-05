# Batch 2: accounts, saved games and progress (Supabase)

## What he does (five minutes, no card)

1. Create a project at https://supabase.com/dashboard (free plan). Pick the region closest to Egypt, for example `eu-central-1`. Skip the card.
2. Open SQL Editor -> New query, paste the whole of `docs/supabase-schema.sql`, press Run. It prints no rows and creates four tables, their indexes, row level security policies and one trigger.
3. Send me the **Project URL** (Project Settings -> Data API -> Project URL), which looks like `https://<ref>.supabase.co`. The publishable key he already sent is the other half.
4. In Authentication -> Providers, email is on by default. For a faster start, turn **Confirm email** off while we test, and back on before launch.

What must never come through chat: the database password and the secret (service role) key. Nothing in the app needs them; if a migration ever does, I will ask for them through a vault link, not a message.

## What I do once the URL arrives

- Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` on the Vercel project (all environments) with the token he saved, then redeploy the preview and the production build.
- Verify the schema took: the tables exist, RLS is on for each of them, and a signed-out client can read nothing.
- Build the account screens: sign up, sign in, sign out, session restore, and a clear "accounts are not enabled" state when the variables are missing.
- Save a game and its review on sign-in: the game row is reused when the same Chess.com game is imported twice, and only the flagged moves are stored.
- Prove the boundary: two test accounts, each unable to read the other's games, checked by querying with the second account's session.

## Design decisions

- **One owner per row.** Every table carries `owner_id` and every policy compares it to `auth.uid()`. There is no role that can read across users except the service role, which only ever runs server-side.
- **No public read of anything.** Unlike a leaderboard, nothing here is readable without a session. A leaderboard, when we get there, will be a view over deliberately exposed columns, not over these tables.
- **Cascade on delete.** Deleting an account deletes its profile, games, reviews and review moves. That is the deletion path the privacy page promises.
- **Local first stays true.** Signed out, the coach still reviews and the import still works; nothing is uploaded until someone signs in and saves.

## Open question for him

Should a review save automatically when he is signed in, or only when he presses save? My default is automatic with a visible "saved to your account" line, and local-only when signed out.
