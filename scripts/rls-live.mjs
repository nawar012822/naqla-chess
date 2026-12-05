#!/usr/bin/env node
/**
 * Live row level security probe. It uses only the PUBLIC anon key, so it is safe to run anywhere
 * (CI included) and only reads, apart from insert attempts that must be refused.
 *
 *   SUPABASE_URL=https://<ref>.supabase.co SUPABASE_ANON_KEY=<publishable key> node scripts/rls-live.mjs
 *
 * A signed-out visitor must never get a row from any table, and must not be able to write or call
 * staff functions. Add new tables to TABLES (a table missing from the list is not checked).
 * The two-account separation proof is docs/rls-check.sql.
 */
export const TABLES = [
  "achievements",
  "announcements",
  "app_admins",
  "audit_log",
  "chat_messages",
  "chat_rooms",
  "community_stickers",
  "content_overrides",
  "daily_challenges",
  "dm_messages",
  "dm_threads",
  "friend_requests",
  "friendships",
  "game_challenges",
  "game_invites",
  "games",
  "matchmaking_queue",
  "notification_prefs",
  "notifications",
  "online_games",
  "online_moves",
  "platform_settings",
  "post_comments",
  "post_reactions",
  "posts",
  "profile_privacy",
  "profiles",
  "push_subscriptions",
  "puzzle_attempts",
  "puzzle_progress",
  "puzzle_review",
  "puzzle_skill",
  "puzzles",
  "rating_history",
  "reports",
  "review_moves",
  "reviews",
  "tournament_entries",
  "tournament_pairings",
  "tournament_rounds",
  "tournaments",
  "translation_overrides",
  "user_achievements",
  "user_blocks",
  "user_ratings",
  "user_roles",
];

export const STAFF_RPCS = ["admin_stats", "admin_alerts", "mod_user_list", "mod_content_list", "reports_list", "mod_warnings_list", "admin_settings_list"];

export async function probe({ url, anonKey }) {
  const headers = { apikey: anonKey, "Content-Type": "application/json" };
  const problems = [];
  for (const table of TABLES) {
    const res = await fetch(`${url}/rest/v1/${table}?select=*&limit=1`, { headers });
    const body = await res.json().catch(() => null);
    if (res.ok && Array.isArray(body) && body.length > 0) problems.push(`${table}: signed-out read returned a row`);
    if (res.ok && !Array.isArray(body)) problems.push(`${table}: unexpected response`);
  }
  for (const table of ["posts", "profiles", "reports", "notifications", "user_roles", "platform_settings"]) {
    const res = await fetch(`${url}/rest/v1/${table}`, { method: "POST", headers: { ...headers, Prefer: "return=minimal" }, body: "{}" });
    if (res.ok) problems.push(`${table}: signed-out insert was accepted`);
  }
  for (const rpc of STAFF_RPCS) {
    const res = await fetch(`${url}/rest/v1/rpc/${rpc}`, { method: "POST", headers, body: "{}" });
    const body = await res.text();
    if (res.ok && body !== "[]" && body !== "null" && body !== "") problems.push(`${rpc}: signed-out call returned data`);
  }
  return { checked: TABLES.length, problems };
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split("/").pop())) {
  const url = process.env.SUPABASE_URL;
  const anonKey = process.env.SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    console.error("Set SUPABASE_URL and SUPABASE_ANON_KEY (the public anon key).");
    process.exit(2);
  }
  const { checked, problems } = await probe({ url, anonKey });
  if (problems.length) {
    console.error(problems.join("\n"));
    process.exit(1);
  }
  console.log(`RLS probe OK: ${checked} tables gave a signed-out visitor no rows, writes and staff functions refused.`);
}
